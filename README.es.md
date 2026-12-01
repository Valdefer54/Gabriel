# Gabriel

Extensión para Google Chrome de escritorio. Analiza noticias, contratos y términos y condiciones en HTML o PDF, cita pasajes verificables y permite hacer preguntas sobre el documento activo. Los PDF deben tener texto seleccionable. Para Google Docs, descarga una copia PDF.

## Ejecutar en tu equipo

Con Node.js 22.13 o posterior, desde esta carpeta:

```sh
npm ci
npm run build
cp -n .env.example .env
```

Guarda la clave de DeepSeek en `DEEPSEEK_API_KEY` dentro de `.env`. El archivo queda fuera de Git y de la extensión compilada. Inicia el servidor con `npm start` y mantenlo abierto durante la demo. Si cambias la clave, reinicia el servidor.

En `chrome://extensions`, activa **Modo de desarrollador**, pulsa **Cargar descomprimida** y elige la carpeta `dist` que se acaba de generar. Tras reconstruir la extensión, pulsa **Recargar** en esa misma pantalla.

## Recorrido de prueba

1. Abre una noticia y pulsa el icono de Gabriel. Revisa **Ver texto preparado** y pulsa **Analizar documento**. El panel reconoce encabezados y marcas de noticia al abrir el documento. Si hacen falta más señales, DeepSeek identifica el tipo durante el análisis. Puedes corregirlo en **Tipo de documento**.
2. Pulsa **Ver pasaje en la página** en un hallazgo. El subrayado requiere una coincidencia única. Usa la pregunta sugerida o escribe una propia.
3. Abre el contrato PDF, pulsa el icono y comprueba el tipo detectado al analizarlo. Para un documento privado, el panel permite elegir una copia local. Comprueba la cita y el número de página en el PDF.
4. Abre las condiciones de uso de un servicio y comprueba que el tipo detectado sea **Términos y condiciones**.
5. Cambia de pestaña o documento y comprueba que el panel comienza una lectura nueva.
6. En X, abre un tweet desde su fecha y pulsa el icono de Gabriel. Comprueba el texto en **Ver texto preparado**, pulsa **Analizar documento** para identificar noticias, posibles expresiones de odio y posibles falacias. También distingue memes, sarcasmo y posible ragebait, y explica qué palabras sugieren una broma o una provocación. En imágenes puede usar el texto alternativo disponible. Cada hallazgo incluye una cita. Puedes preguntar directamente «¿Qué evidencia aporta esta publicación?» y continuar la conversación. Gabriel distingue el tweet principal de las respuestas cargadas en la conversación. Cada cita identifica su publicación. Puedes preguntar «¿Qué respuesta generaliza a partir de un solo caso?». El panel muestra cuántas respuestas entraron en la lectura.

El texto se prepara localmente. Al analizar o preguntar, un servidor en `127.0.0.1:4317` transmite a DeepSeek el texto legible del documento y, en las repreguntas, el contexto de la conversación. La aplicación no conserva un historial en disco ni busca fuentes externas. La verificación comprueba la presencia de la cita, mientras que el lector evalúa si la interpretación está justificada.

Ejecuta las pruebas con `npm test`.
