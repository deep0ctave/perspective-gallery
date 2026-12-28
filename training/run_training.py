import argparse
import os
import runpy
import sys
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the archived Graphdeco trainer with its prebuilt Windows extensions.")
    parser.add_argument("--repository", required=True, type=Path)
    parser.add_argument("training_args", nargs=argparse.REMAINDER)
    args = parser.parse_args()

    training_args = args.training_args
    if training_args and training_args[0] == "--":
        training_args = training_args[1:]
    if not training_args:
        parser.error("Pass the Graphdeco train.py arguments after --.")
    if sys.platform != "win32" or sys.version_info[:2] != (3, 12):
        parser.error("The archived CUDA extensions require 64-bit Windows and CPython 3.12.")

    repository = args.repository.resolve()
    train_script = repository / "train.py"
    rasterizer = repository / "submodules" / "diff-gaussian-rasterization"
    knn = repository / "submodules" / "simple-knn"
    extension_dir = f"build\\lib.win-amd64-cpython-312"
    rasterizer_build = rasterizer / extension_dir
    knn_build = knn / extension_dir
    cuda_runtime = Path(sys.prefix) / "Lib" / "site-packages" / "nvidia" / "cuda_runtime" / "bin"

    required_paths = (
        train_script,
        rasterizer_build / "diff_gaussian_rasterization" / "_C.cp312-win_amd64.pyd",
        knn_build / "simple_knn" / "_C.cp312-win_amd64.pyd",
        cuda_runtime / "cudart64_110.dll",
    )
    for required_path in required_paths:
        if not required_path.is_file():
            raise FileNotFoundError(f"Required training file is missing: {required_path}")

    with os.add_dll_directory(str(cuda_runtime)):
        sys.path[:0] = [str(repository), str(rasterizer_build), str(knn_build)]
        sys.argv = [str(train_script), *training_args]
        runpy.run_path(str(train_script), run_name="__main__")


if __name__ == "__main__":
    main()
