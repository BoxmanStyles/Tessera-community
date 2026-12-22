# Publish in Forum

The easy way is Tessera > Forum > Publish. It prepares the release and opens the request for you.

By hand:

1. Put `tessera.json` at the root of a public repository.
2. Create a GitHub Release with the file that Tessera installs.
3. Open a pull request that adds or changes one file, `forum/entries/<id>.json`. `forum/example.json` shows its shape.

## What gets approved

- The project does what its description says, and has a license.
- It asks only for the permissions it uses.
- Its code can be read. Hidden or scrambled code is declined.
- It doesn't collect data without saying so clearly.
- The person who sends it owns the repository, or has permission to publish it.

A published version never changes. To fix something, publish a new version.
Stars don't count for approval. Approval isn't a guarantee of safety either: it means that someone read this version.

## Report a problem

Open an issue. If it's a security flaw that others could use, open a private report in Security > Report a vulnerability.

---

# Publicar en Forum

Lo más fácil es Tessera > Forum > Publicar: prepara la versión y abre la solicitud por ti. A mano, sigue los tres pasos de arriba. Se aprueba lo que hace lo que dice, tiene licencia, pide solo los permisos que usa, se puede leer y viene de quien puede publicarlo. Una versión publicada nunca cambia. Que algo esté aprobado significa que alguien leyó esa versión, no que sea una garantía.
