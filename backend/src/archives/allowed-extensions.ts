export const ALLOWED_EXTENSIONS: ReadonlySet<string> = new Set(
  [
    'html htm css js mjs map',
    'png jpg jpeg gif webp avif apng svg ico bmp',
    'mp3 ogg oga opus wav m4a aac flac weba mid',
    'mp4 m4v webm ogv mov',
    'woff woff2 ttf otf eot',
    'json geojson webmanifest xml txt md csv tsv yaml yml vtt srt',
    'wasm',
    'bin data mem pck unityweb glb gltf obj mtl hdr ktx2 fnt atlas tmx tmj tsj glsl vert frag wgsl',
  ].flatMap((group) => group.split(' ')),
);
