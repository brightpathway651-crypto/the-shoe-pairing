---
site: example
locale: es
path: /acerca/
translationKey: about
sourceHash: ed2d3f991caadbf92c31429b26c9de716486b5388b4c89278366477c6522e40c
title: Arquitectura del marco
description: Cómo se mantienen separadas la configuración, las rutas, la evidencia y las puertas de publicación.
hero: Arquitectura sin atajos de publicación ocultos
role: utility
parent: null
canonicalQuery: arquitectura del marco astro
status: draft
navOrder: 90
designVariant: reference
---
El marco separa el motor Astro, la configuración de cada sitio, el contenido y la evidencia de las fases. Los cambios de un sitio no alteran el contenido de otro.

## Capa de rutas

Cada URL procede del contenido y de la política de idiomas. Las rutas duplicadas no superan la validación.

## Capa de evidencia

Los archivos de fase empiezan incompletos. Una fase solamente avanza cuando contiene evidencia real y supera el validador.

Vuelva a la [ruta de prueba](/es/).
