# Another Perspective

An immersive gallery where sixteen famous paintings emerge from one newly trained 3D Gaussian splat. Orbit freely: each artwork occupies a different direction around the same 3D scene, and the transitions between them are part of the experience.

- **Live gallery:** <https://deep0ctave.github.io/perspective-gallery/>
- **Blog write-up:** <https://blog.avinashaldhapati.com/another_perspective_devlog_01>
- **Portfolio:** <https://avinashaldhapati.com/projects/another_perspective>

## Explore

Drag to orbit, scroll or pinch to zoom, and use the artwork strip to jump to a painting. The artwork title and description follow the current view. The canvas fills the browser window, with fullscreen and optional auto-rotation controls.

The viewer uses [Three.js](https://threejs.org/) and [Spark](https://sparkjs.dev/). WebGL 2 is required. The first visit downloads the approximately 52 MB trained model.

## Run locally

```powershell
npm ci
npm run dev
```

Open the local address printed by Vite. To make and preview a production build, run `npm run build` followed by `npm run preview`.

## Model and training

The model in `public/model/sixteen-paintings.ply` contains 208,048 Gaussians. It was trained for 7,000 iterations from sixteen artwork images assigned camera positions 22.5 degrees apart around a full orbit. The associated camera angles and framing are in `public/model/views.json`; the artwork catalog and image credits are in `public/artworks.json`.

`training/build_dataset.py` creates the COLMAP-format camera and image files directly; COLMAP itself is not required. `training/run_training.py` launches a compatible Graphdeco Gaussian Splatting checkout and its prebuilt Windows extensions. The archived extension setup used for this model requires 64-bit Windows and CPython 3.12; see `training/requirements.txt` for the Python packages.

For example, in PowerShell, set paths for your dataset, model output, and compatible trainer checkout, then run:

```powershell
$dataset = Join-Path $PWD '..\perspective-gallery-dataset'
$model = Join-Path $PWD '..\perspective-gallery-model'
$trainer = Join-Path $PWD '..\gaussian-splatting-Windows'

python training\build_dataset.py --output $dataset
python training\run_training.py --repository $trainer -- `
  -s $dataset -m $model -r 2 `
  --iterations 7000 --save_iterations 7000 --test_iterations 7000 `
  --densify_until_iter 5000 --quiet
```

The renderer and model are distributed under the non-commercial research and evaluation terms in [`public/model/LICENSE.md`](public/model/LICENSE.md). Review that license before reusing or redistributing them. The source images are identified as public domain by Wikimedia Commons; individual source links are recorded in the artwork catalog.

## Deployment

Pushing to `main` builds the site and deploys it to GitHub Pages using the workflow in `.github/workflows/deploy-pages.yml`. Vite uses relative asset paths so the same build works at the project Pages URL and locally.
