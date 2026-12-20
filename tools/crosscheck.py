"""Check the alignment statistic on a different dataset, kept out of the wheel."""

import numpy as np

from alibi_robotics.io import load


def main():
    for episode in range(5):
        t = load(
            "hf://mohsinarf/so101_pick_blue_cube_into_tray",
            episode=episode,
            revision="1ba30676bf22502233f2ab6be8a6730de8e3ae24",
        )
        score = [
            np.sqrt(np.mean((t.action[8 - d : len(t.t) - d] - t.observed[8:]) ** 2))
            for d in range(9)
        ]
        print(episode, len(t.t), np.argmin(score), np.round(score, 4))


if __name__ == "__main__":
    main()
