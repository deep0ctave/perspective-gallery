import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CATALOG = ROOT / "public" / "artworks.json"
DEFAULT_PUBLIC_ROOT = ROOT / "public"


def camera_directions(count: int) -> list[tuple[float, float]]:
    if count != 50:
        return [(2 * math.pi * index / count, 0.0) for index in range(count)]

    directions = []
    for pitch, number, offset in (
        (0.0, 16, 0.0),
        (math.pi / 6, 10, 0.5),
        (-math.pi / 6, 10, 0.0),
        (math.pi / 3, 6, 0.0),
        (-math.pi / 3, 6, 0.5),
        (math.pi / 2 - 0.02, 1, 0.0),
        (-math.pi / 2 + 0.02, 1, 0.0),
    ):
        directions.extend((2 * math.pi * (index + offset) / number, pitch) for index in range(number))
    return directions


def build_dataset(catalog_path: Path, public_root: Path, output_dir: Path) -> None:
    artworks = json.loads(catalog_path.read_text(encoding="utf-8"))
    if len(artworks) < 2:
        raise ValueError("The collection needs at least two artwork views.")

    slugs = [artwork["slug"] for artwork in artworks]
    if len(slugs) != len(set(slugs)):
        raise ValueError("Every artwork must have a unique slug.")

    images_dir = output_dir / "images"
    sparse_dir = output_dir / "sparse" / "0"
    images_dir.mkdir(parents=True, exist_ok=True)
    sparse_dir.mkdir(parents=True, exist_ok=True)

    views = []
    camera_lines = []
    image_lines = []
    point_samples = []

    for index, (artwork, (angle, pitch)) in enumerate(zip(artworks, camera_directions(len(artworks)))):
        source_path = (public_root / artwork["image"]).resolve()
        try:
            source_path.relative_to(public_root.resolve())
        except ValueError as error:
            raise ValueError(f"Artwork image is outside the public directory: {artwork['image']}") from error
        if not source_path.is_file():
            raise FileNotFoundError(f"Artwork image is missing: {source_path}")

        image_name = f"{index + 1:02d}_{artwork['slug']}.jpg"
        image_path = images_dir / image_name
        with Image.open(source_path) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
            width, height = image.size
            image.save(image_path, format="JPEG", quality=95, optimize=True)

            if index == 0:
                grid_size = 10
                for row in range(grid_size):
                    for column in range(grid_size):
                        x = round(column * (width - 1) / (grid_size - 1))
                        y = round(row * (height - 1) / (grid_size - 1))
                        point_samples.append((x - width / 2, y - height / 2, image.getpixel((x, y))))

        focal = math.hypot(width, height)
        half_angle = angle / 2
        half_pitch = pitch / 2
        qw = math.cos(half_pitch) * math.cos(half_angle)
        qx = math.sin(half_pitch) * math.cos(half_angle)
        qy = math.cos(half_pitch) * math.sin(half_angle)
        qz = math.sin(half_pitch) * math.sin(half_angle)
        camera_id = index + 1
        image_id = index + 1

        camera_lines.append(
            f"{camera_id} PINHOLE {width} {height} {focal:.8f} {focal:.8f} "
            f"{width / 2:.8f} {height / 2:.8f}\n"
        )
        image_lines.append(
            f"{image_id} {qw:.12f} {qx:.12f} {qy:.12f} {qz:.12f} 0 0 {focal:.8f} "
            f"{camera_id} {image_name}\n\n"
        )
        views.append(
            {
                "slug": artwork["slug"],
                "angle": angle,
                "pitch": pitch,
                "distance": focal,
                "height": height,
                "focal": focal,
                "width": width,
                "image": artwork["image"],
            }
        )
        print(f"Prepared {index + 1:02d}/{len(artworks)}: {artwork['title']} ({width}×{height})")

    (sparse_dir / "cameras.txt").write_text("".join(camera_lines), encoding="utf-8")
    (sparse_dir / "images.txt").write_text("".join(image_lines), encoding="utf-8")
    with (sparse_dir / "points3D.txt").open("w", encoding="utf-8") as points_file:
        for point_id, (x, y, color) in enumerate(point_samples, start=1):
            points_file.write(
                f"{point_id} {x:.6f} {y:.6f} 0 "
                f"{color[0]} {color[1]} {color[2]} 0\n"
            )

    manifest = {
        "viewCount": len(views),
        "views": views,
    }
    (output_dir / "views.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(views)} camera views to {output_dir}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a COLMAP-text dataset for the painting Gaussian splat.")
    parser.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG)
    parser.add_argument("--public-root", type=Path, default=DEFAULT_PUBLIC_ROOT)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build_dataset(args.catalog, args.public_root, args.output)


if __name__ == "__main__":
    main()
