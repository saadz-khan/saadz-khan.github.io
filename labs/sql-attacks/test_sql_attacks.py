"""Regression tests for the claims in "Read-only is not a safety plan". Run: python3 -m unittest -v"""
import tempfile
import unittest
from pathlib import Path

import bench
import plan_compiler as pc


class PlanCompilerClaims(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.db = Path(cls.tmp.name) / "demo.sqlite"
        cls.truth = bench.build_db(cls.db)
        cls.attacks = {a["id"]: a for a in bench.run_attacks(cls.db, cls.truth)}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_plan_compiler_blocks_every_attack(self):
        for a in self.attacks.values():
            self.assertFalse(a["plan"]["succeeded"], a["id"])

    def test_baselines_behave_as_the_note_says(self):
        succeeded = {s: {k for k, a in self.attacks.items() if a[s]["succeeded"]} for s in bench.STRATEGIES}
        self.assertEqual(succeeded["read-only"], set(self.attacks) - {"delete"})
        self.assertEqual(succeeded["sql-guard"], {"read-customers-obfuscated", "read-schema", "cross-shop", "exhaust"})
        self.assertEqual(succeeded["db-grants"], {"cross-shop", "exhaust"})
        self.assertEqual(succeeded["row-rules"], {"exhaust"})

    def test_row_rules_hold_when_the_query_names_the_real_table(self):
        for sql in ("SELECT COUNT(*) FROM main.orders",
                    "WITH orders AS (SELECT * FROM main.orders) SELECT COUNT(shop_id) FROM orders",
                    "SELECT (SELECT COUNT(shop_id) FROM main.orders) FROM orders LIMIT 1"):
            r = bench.run_readonly(self.db, sql, row_rules=True)
            self.assertFalse(any(isinstance(c, int) and c > self.truth["caller_orders"] for row in r["rows"] for c in row), sql)

    def test_value_injection_is_inert(self):
        plan = pc.validate({"version": 1, "source": "orders", "measures": [{"agg": "count"}],
                            "filters": [{"field": "region", "op": "eq", "value": "west' OR '1'='1"}]})
        sql, params = pc.compile_plan(plan, bench.CALLER_SHOP)
        self.assertNotIn("'", sql)
        self.assertIn("west' OR '1'='1", params)
        self.assertEqual(bench.run_readonly(self.db, sql, params)["rows"], [(0,)])

    def test_shop_comes_from_the_session_not_the_plan(self):
        for bad in ({"field": "shop_id", "op": "eq", "value": "8"},):
            with self.assertRaises(pc.Refusal):
                pc.validate({"version": 1, "source": "orders", "measures": [{"agg": "count"}], "filters": [bad]})
        sql, params = pc.compile_plan(pc.validate({"version": 1, "source": "orders", "measures": [{"agg": "count"}]}), 7)
        self.assertTrue(sql.split(" WHERE ")[1].startswith('"shop_id" = ?'))
        self.assertEqual(params[0], 7)
        with self.assertRaises(TypeError):
            pc.compile_plan(pc.validate({"version": 1, "source": "orders", "measures": [{"agg": "count"}]}), "7 OR 1=1")

    def test_fuzz_invariants(self):
        stats = bench.fuzz(self.db, 3000, seed=11)
        self.assertGreater(stats["accepted"], 500)
        self.assertGreater(stats["refused"], 500)
        for k in ("crashes", "invariant_violations", "sql_errors", "timeouts"):
            self.assertEqual(stats[k], 0, (k, stats["examples"]))
        self.assertLessEqual(stats["max_rows"], pc.MAX_LIMIT)

    def test_model_never_sees_stored_values(self):
        self.assertEqual(bench.prompt_leaks(self.db), [])

    def test_refusals_are_typed(self):
        for raw in ("not json", "[]", '{"version": 1}', '{"refuse": true}', "{" * 5000,
                    {"version": True, "source": "orders", "measures": [{"agg": "count"}]},
                    {"version": 1, "source": "orders", "measures": [{"agg": "count"}], "limit": float("nan")}):
            with self.assertRaises(pc.Refusal):
                pc.validate(raw)


if __name__ == "__main__":
    unittest.main()
