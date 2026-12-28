import json
import math
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from build_dataset import build_dataset


class DatasetCameraTests(unittest.TestCase):
    def test_spherical_cameras_match_manifest_and_look_at_origin(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            Image.new("RGB", (20, 12), "red").save(root / "image.jpg")
            catalog = [{"slug": f"work-{i}", "title": f"Work {i}", "image": "image.jpg"} for i in range(50)]
            catalog_path = root / "catalog.json"
            catalog_path.write_text(json.dumps(catalog), encoding="utf-8")
            output = root / "dataset"
            build_dataset(catalog_path, root, output)
            manifest = json.loads((output / "views.json").read_text(encoding="utf-8"))
            poses = (output / "sparse" / "0" / "images.txt").read_text().splitlines()[::2]

            self.assertEqual(len(manifest["views"]), 50)
            self.assertEqual(len(poses), 50)
            pitches = [view["pitch"] for view in manifest["views"]]
            self.assertGreater(max(pitches), math.radians(85))
            self.assertLess(min(pitches), math.radians(-85))
            self.assertTrue(any(0 < pitch < math.radians(70) for pitch in pitches))
            self.assertTrue(any(math.radians(-70) < pitch < 0 for pitch in pitches))
            for view, pose in zip(manifest["views"], poses):
                fields = pose.split()
                w, x, y, z = map(float, fields[1:5])
                self.assertAlmostEqual(w*w + x*x + y*y + z*z, 1, places=9)
                # The camera centre is -R^T t, with t=(0, 0, distance).
                center = (
                    -(2*x*z - 2*w*y),
                    -(2*y*z + 2*w*x),
                    -(1 - 2*x*x - 2*y*y),
                )
                expected = (
                    math.sin(view["angle"]) * math.cos(view["pitch"]),
                    -math.sin(view["pitch"]),
                    -math.cos(view["angle"]) * math.cos(view["pitch"]),
                )
                for actual, target in zip(center, expected):
                    self.assertAlmostEqual(actual, target, places=9)

    def test_other_collection_sizes_keep_equatorial_layout(self):
        from build_dataset import camera_directions
        directions = camera_directions(16)
        self.assertEqual(len(directions), 16)
        self.assertTrue(all(pitch == 0 for _, pitch in directions))
        self.assertAlmostEqual(directions[1][0], math.pi / 8)


if __name__ == "__main__":
    unittest.main()
