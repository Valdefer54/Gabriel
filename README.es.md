# Gabriel

The [English project guide](README.md) covers installation, analysis and the interactive walkthrough.

## Resumen en español
El panel funciona en local y Gabriel envía el texto a DeepSeek solo después de que el lector elige **Start analysis** o **Ask**. La verificación cubre únicamente que las palabras citadas aparecen en la página indicada. No comprueba si una afirmación es verdadera. El lector decide si el pasaje respalda la interpretación. Los hallazgos y las respuestas están en inglés, y las citas se conservan en el idioma original.

El simulador de la página de inicio (`site/`) usa páginas simuladas. Al pulsar **Start analysis**, el texto de la página simulada se envía a un endpoint del mismo origen que ejecuta el análisis con DeepSeek, y la página vuelve a verificar cada cita contra ese texto. No se recoge nada más del visitante. Si el endpoint no está disponible, se muestran ejemplos preparados con su etiqueta. La verificación no comprueba si una afirmación es verdadera.
