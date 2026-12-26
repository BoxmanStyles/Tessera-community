# Perplexity

Investiga en la web desde Tessera con la API de Perplexity y tu propia clave.

**No es un producto oficial de Perplexity** ni está respaldado por ellos.

**Todavía no se ha probado con la API real**, solo con respuestas simuladas. Si algo falla, cuéntalo en Forum.

## Cuánto cuesta

La API se paga por uso, con saldo que compras en su consola. Es un servicio distinto de las suscripciones Pro y Max: no
hace falta tener una, y este módulo no puede usarla. Cada respuesta muestra lo que Perplexity dice que costó.

## Cómo se usa

1. Crea una clave en https://console.perplexity.ai/project/keys y añade saldo.
2. Abre el módulo y pulsa «Poner mi clave». La guarda Tessera en tu equipo; el módulo nunca la ve.
3. Escribe tu pregunta y elige «Rápida», «Profunda» o «Comparar».
4. Pulsa un número de la respuesta para ver su fuente.

Una investigación profunda tarda minutos y cuesta más. Sigue en Perplexity aunque cierres Tessera, y se recoge al volver.

En Muse y en los chats de agentes: `/perplexity` pregunta, `/research` investiga a fondo y `/perplexity-open` abre el módulo.
Cada petición de Muse o de un agente pide tu permiso.

## Qué se envía

A Perplexity van tu pregunta, los filtros y, si sigues preguntando, las respuestas anteriores de esa investigación. Al
comparar dos, van las dos. Perplexity guarda las profundas para poder recogerlas. Lo demás se queda en tu equipo.

## Límites

- Una respuesta puede equivocarse aunque tenga fuentes: compruébalas.
- Las direcciones se copian; el módulo no abre páginas.
- Guarda hasta 5 MB. Avisa cuando se va llenando.

Las capturas usan respuestas y fuentes inventadas para las pruebas. El código tiene licencia MIT.
