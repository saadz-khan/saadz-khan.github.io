import unittest

from leakcheck import nearest, overlap

ANSWER = "Please send the signed form to our office before noon on Friday so that we can file it."


class LeakCheck(unittest.TestCase):
    def test_a_pasted_answer_is_found(self):
        self.assertEqual(overlap(ANSWER, "Style guide. " + ANSWER + " Thank you."), 1.0)

    def test_an_unrelated_prompt_scores_zero(self):
        self.assertEqual(overlap(ANSWER, "Write short letters. Use plain words. Sign with the firm's name."), 0.0)

    def test_an_answer_shorter_than_a_phrase_scores_zero(self):
        self.assertEqual(overlap("too short", "too short"), 0.0)

    def test_the_near_twin_is_the_nearest(self):
        twin = ANSWER.replace("Friday", "Monday")
        score, i = nearest(ANSWER, ["Dear all, the office is closed.", twin])
        self.assertEqual(i, 1)
        self.assertGreater(score, 0.9)

    def test_an_empty_pool_has_no_neighbour(self):
        self.assertEqual(nearest(ANSWER, []), (0.0, -1))

    def test_a_leaked_idea_is_not_found(self):
        """The limit the guide states: the same knowledge in other words passes."""
        self.assertEqual(overlap(ANSWER, "Ask for the form back by midday at the end of the week."), 0.0)


if __name__ == "__main__":
    unittest.main()
