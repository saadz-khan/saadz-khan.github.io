"""Two checks to run before reporting an evaluation score. From the guide
"Before you trust an eval score" (saadz-khan.github.io/notes/before-you-trust-an-eval-score).

Both find copies. Neither finds a leaked idea: rules written by someone who had seen the answers
pass both, so also ask who wrote each part of the prompt, and what they had read.
"""
from difflib import SequenceMatcher


def overlap(answer: str, shown: str, n: int = 8) -> float:
    """Share of the answer's n-word phrases that appear word for word in what the model was shown."""
    def phrases(text):
        words = text.lower().split()
        return {tuple(words[i:i + n]) for i in range(len(words) - n + 1)}
    wanted = phrases(answer)
    return len(wanted & phrases(shown)) / len(wanted) if wanted else 0.0


def nearest(answer: str, pool: list[str]) -> tuple[float, int]:
    """How similar the closest item in the example pool is to the answer (0 to 1), and its position."""
    return max(((SequenceMatcher(None, answer.split(), other.split(), autojunk=False).ratio(), i)
                for i, other in enumerate(pool)), default=(0.0, -1))
