# Another Perspective

An immersive gallery where fifty famous paintings emerge from one newly trained 3D Gaussian splat. Orbit freely: each artwork occupies a different direction on the same 3D scene, including views from above and below.

- **Live gallery:** <https://deep0ctave.github.io/perspective-gallery/>
- **Blog write-up:** <https://blog.avinashaldhapati.com/another_perspective_devlog_01>
- **Portfolio:** <https://avinashaldhapati.com/projects/another_perspective>

## Explore

Drag to orbit, scroll or pinch to zoom, and open **Collection** to jump to a painting. The artwork title and description follow the current view. The canvas fills the browser window; zoom, fullscreen and auto-rotation are available under the more-controls button.

The viewer uses [Three.js](https://threejs.org/) and [Spark](https://sparkjs.dev/). WebGL 2 is required. The first visit downloads approximately 104 MiB of model data. The paintings are approximations rendered from a shared splat, so fine detail and views between paintings can be distorted.

## Run locally

```powershell
npm ci
npm run dev
```

Open the local address printed by Vite. To make and preview a production build, run `npm run build` followed by `npm run preview`.

## Model and training

The 50-view model contains 438,316 Gaussians and is stored losslessly in three `public/model/fifty-paintings.ply.part-*` files. The viewer streams these parts in order as one PLY; the split keeps each file within GitHub's file-size limit. The model was trained for 32,000 iterations: 7,000 at half image resolution, followed by 25,000 at full source resolution. The camera layout includes an equatorial ring, rings at ±30° and ±60°, and views near both poles. Camera angles and framing are in `public/model/views.json`; artwork descriptions, source links and public-domain labels are in `public/artworks.json`.

`training/build_dataset.py` creates the COLMAP-format camera and image files directly; COLMAP itself is not required. `training/run_training.py` launches a compatible Graphdeco Gaussian Splatting checkout and its prebuilt Windows extensions. The archived extension setup used for this model requires 64-bit Windows and CPython 3.12; see `training/requirements.txt` for the Python packages.

For example, in PowerShell, set paths for your dataset, model outputs, and compatible trainer checkout, then run:

```powershell
$dataset = Join-Path $PWD '..\perspective-gallery-dataset'
$coarse = Join-Path $PWD '..\perspective-gallery-coarse'
$fine = Join-Path $PWD '..\perspective-gallery-fine'
$final = Join-Path $PWD '..\perspective-gallery-final'
$trainer = Join-Path $PWD '..\gaussian-splatting-Windows'

python training\build_dataset.py --output $dataset
python training\run_training.py --repository $trainer -- `
  -s $dataset -m $coarse -r 2 --data_device cpu `
  --iterations 12000 --checkpoint_iterations 7000 `
  --densify_until_iter 8000 --quiet

# Only load checkpoints you generated yourself or otherwise trust.
$env:TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD = '1'
python training\run_training.py --repository $trainer -- `
  -s $dataset -m $fine -r 1 --data_device cpu `
  --start_checkpoint (Join-Path $coarse 'chkpnt7000.pth') `
  --iterations 24000 --checkpoint_iterations 24000 `
  --densify_until_iter 18000 --quiet
python training\run_training.py --repository $trainer -- `
  -s $dataset -m $final -r 1 --data_device cpu `
  --start_checkpoint (Join-Path $fine 'chkpnt24000.pth') `
  --iterations 32000 --save_iterations 32000 `
  --densify_until_iter 28000 --quiet
Remove-Item Env:\TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD
```

PyTorch 2.6 and later need the environment setting above to resume this trainer's checkpoints; it allows pickle loading, so never use it with an untrusted checkpoint. To publish a new model, split its PLY into three consecutive parts and regenerate `public/model/views.json` from the matching dataset.

The renderer and model are distributed under the non-commercial research and evaluation terms in [`public/model/LICENSE.md`](public/model/LICENSE.md). Review that license before reusing or redistributing them. The source images are identified as public domain by Wikimedia Commons; individual source links are recorded in the artwork catalog.

## Deployment

Pushing to `main` builds the site and deploys it to GitHub Pages using the workflow in `.github/workflows/deploy-pages.yml`. Vite uses relative asset paths so the same build works at the project Pages URL and locally.
