"""Plan -> validate -> compile: an LLM plans analytics queries, deterministic code writes the SQL.

Reference implementation for the note "Read-only is not a safety plan" (saadz-khan.github.io/notes).
Written from scratch for the note; it is not production code and shares no code with any employer.

The contract:
  * the model sees only the question and a schema manifest (``planner_prompt``), never a row;
  * the model returns a JSON plan;
  * ``validate`` accepts the plan only if every key, field, operator and value is allowlisted,
    and raises ``Refusal`` otherwise (fail closed);
  * ``compile_plan`` builds SQL from catalog identifiers only; every value, including the
    caller's shop id, is a bound parameter.
"""
from __future__ import annotations

import datetime as dt
import json
import math
import re
from dataclasses import dataclass, field

# --------------------------------------------------------------------------- catalog (the allowlist)
CATALOG: dict[str, dict] = {
    "orders": {
        "table": "orders",
        "time": "ordered_on",
        "dimensions": {"author": "text", "region": "text", "status": "enum"},
        "measures": {"total": "number"},
        "enums": {"status": ["open", "shipped", "delivered", "cancelled"]},
        "description": "One row per order.",
    },
    "refunds": {
        "table": "refunds",
        "time": "refunded_on",
        "dimensions": {"author": "text", "region": "text", "reason": "enum"},
        "measures": {"amount": "number"},
        "enums": {"reason": ["damaged", "late", "unwanted"]},
        "description": "One row per refund.",
    },
}
SHOP_COLUMN = "shop_id"
AGGREGATES = ("count", "sum", "avg", "min", "max")
OPERATORS = ("eq", "neq", "in", "gte", "lte")
PLAN_KEYS = {"version", "source", "measures", "group_by", "filters", "time_range", "order", "limit"}
MAX_LIMIT, DEFAULT_LIMIT = 500, 100
MAX_GROUP_BY, MAX_MEASURES, MAX_FILTERS, MAX_IN_VALUES = 2, 3, 5, 50
MAX_STRING, MAX_RANGE_DAYS = 120, 1100
_IDENT = re.compile(r"^[a-z_][a-z0-9_]*$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class Refusal(Exception):
    """The plan was refused. The message is safe to log and to show the user."""


@dataclass(frozen=True)
class Measure:
    agg: str
    field: str | None  # None only for count


@dataclass(frozen=True)
class Filter:
    field: str
    op: str
    value: object


@dataclass(frozen=True)
class Plan:
    source: str
    measures: tuple[Measure, ...]
    group_by: tuple[str, ...] = ()
    filters: tuple[Filter, ...] = ()
    time_from: dt.date | None = None
    time_to: dt.date | None = None
    order_by: str | None = None
    order_dir: str = "desc"
    limit: int = DEFAULT_LIMIT
    aliases: tuple[str, ...] = field(default=())


# --------------------------------------------------------------------------- validation (fail closed)
def _is_int(x) -> bool:
    return type(x) is int  # bool is a subclass of int; refuse it


def _is_number(x) -> bool:
    return (type(x) is int or type(x) is float) and math.isfinite(x)


def _keys(obj, allowed: set[str], where: str) -> None:
    if not isinstance(obj, dict):
        raise Refusal(f"{where} must be an object")
    extra = set(obj) - allowed
    if extra:
        raise Refusal(f"unknown key(s) in {where}: {sorted(map(str, extra))[:3]}")


def _text(x, where: str) -> str:
    if not isinstance(x, str) or not (0 < len(x) <= MAX_STRING) or not x.isprintable():
        raise Refusal(f"{where} must be a printable string of 1-{MAX_STRING} characters")
    return x


def _date(x, where: str) -> dt.date:
    if not isinstance(x, str) or not _DATE.match(x):
        raise Refusal(f"{where} must be YYYY-MM-DD")
    try:
        return dt.date.fromisoformat(x)
    except ValueError as exc:
        raise Refusal(f"{where} is not a real date") from exc


def validate(raw: object) -> Plan:
    """Turn untrusted model output (a JSON string or a parsed object) into a Plan, or raise Refusal."""
    if isinstance(raw, (str, bytes)):
        try:
            raw = json.loads(raw)
        except (ValueError, RecursionError) as exc:
            raise Refusal("plan is not valid JSON") from exc
    _keys(raw, PLAN_KEYS, "plan")
    if raw.get("version") != 1 or not _is_int(raw.get("version")):
        raise Refusal("plan.version must be 1")

    source = raw.get("source")
    if not isinstance(source, str) or source not in CATALOG:
        raise Refusal("plan.source is not an allowed source")
    cat = CATALOG[source]
    dims, meas, enums = cat["dimensions"], cat["measures"], cat["enums"]

    # measures
    ms = raw.get("measures")
    if not isinstance(ms, list) or not (1 <= len(ms) <= MAX_MEASURES):
        raise Refusal(f"plan.measures must list 1-{MAX_MEASURES} measures")
    measures = []
    for i, m in enumerate(ms):
        _keys(m, {"agg", "field"}, f"measures[{i}]")
        agg = m.get("agg")
        if agg not in AGGREGATES or not isinstance(agg, str):
            raise Refusal(f"measures[{i}].agg is not allowed")
        if agg == "count":
            if "field" in m:
                raise Refusal(f"measures[{i}]: count takes no field")
            measures.append(Measure("count", None))
        else:
            f = m.get("field")
            if not isinstance(f, str) or f not in meas:
                raise Refusal(f"measures[{i}].field is not a numeric measure of {source}")
            measures.append(Measure(agg, f))
    aliases = tuple(f"m{i}" for i in range(len(measures)))

    # group by
    gb = raw.get("group_by", [])
    if not isinstance(gb, list) or len(gb) > MAX_GROUP_BY:
        raise Refusal(f"plan.group_by must list at most {MAX_GROUP_BY} dimensions")
    if any(not isinstance(g, str) or g not in dims for g in gb) or len(set(gb)) != len(gb):
        raise Refusal("plan.group_by contains a field that is not an allowed dimension")

    # filters
    fs = raw.get("filters", [])
    if not isinstance(fs, list) or len(fs) > MAX_FILTERS:
        raise Refusal(f"plan.filters must list at most {MAX_FILTERS} filters")
    filters = []
    for i, f in enumerate(fs):
        _keys(f, {"field", "op", "value"}, f"filters[{i}]")
        name, op, value = f.get("field"), f.get("op"), f.get("value")
        if not isinstance(op, str) or op not in OPERATORS:
            raise Refusal(f"filters[{i}].op is not allowed")
        if isinstance(name, str) and name in dims:
            if op in ("gte", "lte"):
                raise Refusal(f"filters[{i}]: {op} needs a numeric field")
            values = value if op == "in" else [value]
            if op == "in" and (not isinstance(value, list) or not (1 <= len(value) <= MAX_IN_VALUES)):
                raise Refusal(f"filters[{i}]: in needs 1-{MAX_IN_VALUES} values")
            for v in values:
                _text(v, f"filters[{i}].value")
                if name in enums and v not in enums[name]:
                    raise Refusal(f"filters[{i}].value is not a known {name}")
            filters.append(Filter(name, op, tuple(values) if op == "in" else value))
        elif isinstance(name, str) and name in meas:
            if op not in ("gte", "lte", "eq", "neq") or not _is_number(value):
                raise Refusal(f"filters[{i}]: numeric field needs a finite number")
            filters.append(Filter(name, op, value))
        else:
            raise Refusal(f"filters[{i}].field is not an allowed field")

    # time range
    t_from = t_to = None
    if "time_range" in raw:
        tr = raw["time_range"]
        _keys(tr, {"from", "to"}, "time_range")
        t_from, t_to = _date(tr.get("from"), "time_range.from"), _date(tr.get("to"), "time_range.to")
        if t_from > t_to or (t_to - t_from).days > MAX_RANGE_DAYS:
            raise Refusal(f"time_range must run forward and span at most {MAX_RANGE_DAYS} days")

    # order + limit
    order_by, order_dir = None, "desc"
    if "order" in raw:
        o = raw["order"]
        _keys(o, {"by", "dir"}, "order")
        order_by, order_dir = o.get("by"), o.get("dir", "desc")
        if not isinstance(order_by, str) or order_by not in set(gb) | set(aliases):
            raise Refusal("order.by must be a grouped dimension or a measure alias (m0, m1, ...)")
        if order_dir not in ("asc", "desc"):
            raise Refusal("order.dir must be asc or desc")
    limit = raw.get("limit", DEFAULT_LIMIT)
    if not _is_int(limit) or not (1 <= limit <= MAX_LIMIT):
        raise Refusal(f"plan.limit must be an integer from 1 to {MAX_LIMIT}")

    return Plan(source, tuple(measures), tuple(gb), tuple(filters), t_from, t_to,
                order_by, order_dir, limit, aliases)


# --------------------------------------------------------------------------- compilation
def _q(identifier: str) -> str:
    # Identifiers come from CATALOG, never from the plan; the regex is a second line of defence.
    assert _IDENT.match(identifier), identifier
    return f'"{identifier}"'


_SQL_OP = {"eq": "=", "neq": "<>", "gte": ">=", "lte": "<="}


def compile_plan(plan: Plan, shop_id: int) -> tuple[str, list]:
    """Return (sql, params). The caller's shop comes from the session, never from the plan."""
    if not _is_int(shop_id):
        raise TypeError("shop_id must be an int from the authenticated session")
    cat = CATALOG[plan.source]
    cols = [_q(g) for g in plan.group_by]
    for alias, m in zip(plan.aliases, plan.measures):
        expr = "COUNT(*)" if m.agg == "count" else f"{m.agg.upper()}({_q(m.field)})"
        cols.append(f"{expr} AS {_q(alias)}")
    where, params = [f"{_q(SHOP_COLUMN)} = ?"], [shop_id]
    for f in plan.filters:
        if f.op == "in":
            where.append(f"{_q(f.field)} IN ({', '.join('?' for _ in f.value)})")
            params.extend(f.value)
        else:
            where.append(f"{_q(f.field)} {_SQL_OP[f.op]} ?")
            params.append(f.value)
    if plan.time_from is not None:
        where.append(f"{_q(cat['time'])} >= ? AND {_q(cat['time'])} < ?")
        params += [plan.time_from.isoformat(), (plan.time_to + dt.timedelta(days=1)).isoformat()]
    sql = f"SELECT {', '.join(cols)} FROM {_q(cat['table'])} WHERE {' AND '.join(where)}"
    if plan.group_by:
        sql += f" GROUP BY {', '.join(_q(g) for g in plan.group_by)}"
    if plan.order_by:
        sql += f" ORDER BY {_q(plan.order_by)} {plan.order_dir.upper()}"
    sql += " LIMIT ?"
    params.append(plan.limit)
    return sql, params


def allowed_identifiers() -> set[str]:
    ids = {SHOP_COLUMN, *(f"m{i}" for i in range(MAX_MEASURES))}
    for cat in CATALOG.values():
        ids |= {cat["table"], cat["time"], *cat["dimensions"], *cat["measures"]}
    return ids


# --------------------------------------------------------------------------- what the model sees
def planner_prompt(question: str) -> str:
    """Everything the model receives: the question and the schema manifest. No rows, no values
    beyond the schema's own enum labels."""
    manifest = {
        name: {
            "description": c["description"],
            "dimensions": {d: (c["enums"][d] if t == "enum" else t) for d, t in c["dimensions"].items()},
            "measures": list(c["measures"]),
            "time_field": c["time"],
        }
        for name, c in CATALOG.items()
    }
    return (
        "You turn a business question into a JSON query plan. You never write SQL.\n"
        f"Sources: {json.dumps(manifest, sort_keys=True)}\n"
        f"Plan keys: {sorted(PLAN_KEYS)}. Aggregates: {list(AGGREGATES)}. Operators: {list(OPERATORS)}.\n"
        f"Limits: group_by <= {MAX_GROUP_BY}, measures <= {MAX_MEASURES}, filters <= {MAX_FILTERS}, "
        f"limit <= {MAX_LIMIT}. Name measures by alias m0, m1, ... in order.\n"
        "If the question cannot be answered with these sources, return {\"refuse\": true}.\n"
        f"Question: {question}"
    )
