# Convertidor a Markdown

Convierte PDF, escaneos, fotos y capturas en Markdown ordenado, texto o JSON. Todo se procesa en tu PC y el archivo original no cambia.

## Cómo se usa

1. Al instalarlo, acepta la descarga del lector de PDF (11 MB).
2. Suelta tus archivos o una carpeta, o pega una captura con Ctrl+V.
3. A la izquierda ves el original y a la derecha el resultado. Puedes corregirlo a mano.
4. Si una página es un escaneo, Tessera te ofrece añadir el OCR (unos 140 MB).
5. Copia el resultado, expórtalo, guárdalo en Folio o envíalo a Muse.

También funciona desde el menú de un archivo en Atelier, Folio y Board, y con los comandos `/markdown`, `/ocr`, `/extract`, `/convert` y `/optimize-context`.

## Qué puedes elegir

- **Markdown optimizado**: une párrafos cortados y quita encabezados repetidos.
- **Extracción fiel**: todos los textos de cada página, en su sitio.
- **Contexto para IA**: fragmentos con sus títulos y páginas.
- **Resumen con IA**: lo escribe el modelo que elegiste en Tessera.
- **OCR avanzado**: más lento, para letra pequeña o mala calidad.

El resumen y la descripción de imágenes envían contenido al modelo que tengas configurado y quedan marcados como hechos por IA. Lo demás no sale de tu PC.

## Límites

- Las fórmulas salen como texto, no como LaTeX.
- El OCR puede juntar palabras o perder el sangrado del código. Las palabras dudosas se señalan para que las revises.
- El número de tokens es una estimación. A veces enviar la imagen original ocupa menos, y el módulo te lo dice.
- Al cerrar el módulo se pierden la cola y los cambios que no exportaste.

## Requisitos

Tessera 1.6.8 en Windows o Linux de 64 bits. El lector ocupa unos 32 MB y el OCR unos 380 MB. El OCR usa unos 750 MB de memoria mientras lee. En Windows necesita Microsoft Visual C++ Redistributable.

## Licencias

El módulo es MIT. Sus motores se descargan aparte: PDFium y pypdfium2 (BSD-3-Clause y Apache-2.0), Pillow (MIT-CMU), RapidOCR y los modelos PP-OCRv6 (Apache-2.0) y ONNX Runtime (MIT).

## Desinstalar

Desde Plugins > Comunidad. Puedes conservar o borrar sus datos, y los motores se quitan en Configuración > Motores y dependencias.
