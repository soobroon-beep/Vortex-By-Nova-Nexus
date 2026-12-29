#!/bin/bash
# Junta las capturas en una hoja pequeña y la escribe en el registro (los datos son simulados). tests/aparatos/hoja.sh <carpeta>
cd "$1" || exit 0; ls *.png >/dev/null 2>&1 || exit 0; mkdir -p mini
for f in *.png; do if command -v sips >/dev/null; then sips -Z 640 -s format jpeg -s formatOptions 45 "$f" --out "mini/${f%.png}.jpg" >/dev/null; else convert "$f" -resize 640x640 -quality 45 "mini/${f%.png}.jpg"; fi; done
for f in mini/*.jpg; do echo "HOJA>> $(basename "$f") $(base64 < "$f" | tr -d '\n')"; done
