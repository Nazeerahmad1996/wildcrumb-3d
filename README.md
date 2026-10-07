# WildCrumb 3D

A static bakery website with a Three.js cookie scene.

## Run locally

Serve this folder with a static HTTP server:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/.

## Scroll performance

The opening loader prepares the eight original images, textures and model before entering the scene. The Three.js canvas follows native scroll positions directly, renders only when input or layout changes, and pauses when the page is hidden. Mouse tilt uses elapsed time so it behaves consistently on 60 Hz and 120 Hz displays.

The original images, mesh, lighting and renderer resolution are retained. A static original cookie image keeps the page usable on devices without WebGL.

Run the motion regression tests with Node:

```sh
node --test tests/*.test.cjs
```

See [the measured scroll review](docs/scroll-performance.md) for the changes and browser verification.

## Model archive

`assets/Cookie(1).rar` is tracked with Git LFS. Install Git LFS and run `git lfs pull` after cloning to retrieve that source archive. The extracted models and textures used by the website are included as regular Git files.
