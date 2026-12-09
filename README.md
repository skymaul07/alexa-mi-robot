<div align="center">

# 🤖 Mi Robot — Alexa + DeepSeek

**Convertí un Echo Dot en un asistente de IA conversacional, con búsqueda web en tiempo real, sin cambiar de dispositivo.**

![Alexa](https://img.shields.io/badge/Amazon_Alexa-Skill-00CAFF?style=for-the-badge&logo=amazonalexa&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Alexa--hosted-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-Serverless-FF9900?style=for-the-badge&logo=awslambda&logoColor=white)
![DeepSeek](https://img.shields.io/badge/DeepSeek-API-4D6BFE?style=for-the-badge)
![License](https://img.shields.io/badge/licencia-MIT-green?style=for-the-badge)

*"Alexa, abre mi robot"* → y a partir de ahí hablás con una IA de verdad hasta que digas *"chau robot"*.

</div>

---

## 📌 ¿Qué es?

Alexa es excelente para controlar la casa (luces, música, alarmas), pero responde de forma limitada a preguntas abiertas, no mantiene una conversación y no razona como los modelos de lenguaje actuales.

**Mi Robot** es una *custom skill* de Alexa que funciona como puente: abre una **sesión de conversación continua** en el Echo Dot y envía cada frase a un modelo de lenguaje (**DeepSeek**), que responde en voz por el mismo parlante. Cuando el usuario quiere volver a la Alexa normal, lo dice y la sesión se cierra.

### Ejemplo real de uso

```
👤  Alexa, abre mi robot
🤖  Mi Robot activado. Preguntame lo que quieras. Para volver a Alexa, decí: chau robot.

👤  ¿Qué hora es?
🤖  En Buenos Aires son las once y cuarenta y cinco de la noche, domingo 6 de diciembre.

👤  Dame un resumen de las noticias de bitcoin de hoy
🤖  Hoy el bitcoin rebotó con fuerza después de tocar un mínimo de casi tres años...   ← búsqueda web en vivo

👤  ¿Cuántos días tiene el año?
🤖  Un año común tiene trescientos sesenta y cinco días; los bisiestos, trescientos sesenta y seis.

👤  Chau robot
🤖  Listo, saliste de Mi Robot. Ya estás con Alexa.
```

---

## ✨ Funcionalidades

| | Funcionalidad | Detalle |
|---|---|---|
| 💬 | **Conversación continua** | No hay que repetir "Alexa" en cada pregunta: la sesión queda abierta. |
| 🧠 | **Memoria de contexto** | Recuerda los últimos 8 intercambios, así se pueden hacer repreguntas ("¿y eso cuánto tarda?"). |
| 🌐 | **Búsqueda web inteligente** | Activa la búsqueda de DeepSeek **solo** cuando la pregunta la necesita (noticias, precios, "hoy"...), para que el resto de las respuestas sean rápidas. |
| 🕐 | **Conciencia de fecha y hora** | Inyecta la fecha y hora local (Buenos Aires) en cada consulta. |
| 🗣️ | **Respuestas pensadas para voz** | Limpia markdown, enlaces y citas antes de hablar; respuestas cortas en español rioplatense. |
| ⏱️ | **Manejo del límite de tiempo** | Alexa espera unos 8 s como máximo: la skill corta a los 7,3 s y avisa en lugar de fallar en silencio. |
| 🚪 | **Salida por voz** | "Chau robot", "salir", "Alexa, stop" devuelven el control a Alexa. |

---

## 🏗️ Arquitectura

```mermaid
sequenceDiagram
    actor U as Usuario
    participant E as Echo Dot
    participant A as Alexa (NLU)
    participant L as Skill en AWS Lambda<br/>(Node.js)
    participant D as DeepSeek API

    U->>E: "Alexa, abre mi robot"
    E->>A: audio
    A->>L: LaunchRequest
    L-->>E: "Mi Robot activado..." (sesión abierta)
    U->>E: "¿Noticias de bitcoin de hoy?"
    E->>A: audio
    A->>L: PreguntaIntent {pregunta}
    L->>L: ¿necesita búsqueda web? → sí
    L->>D: chat/completions + historial + fecha/hora + web_search
    D-->>L: respuesta en texto
    L->>L: limpieza para voz + guarda historial
    L-->>E: respuesta hablada (sesión sigue abierta)
    U->>E: "Chau robot"
    A->>L: SalirIntent
    L-->>E: "Listo, ya estás con Alexa" (fin de sesión)
```

### Cómo captura texto libre

Alexa no está pensada para recibir "cualquier frase": interpreta *intents* predefinidos. Para pasar la pregunta completa al modelo se usa un **intent comodín** (`PreguntaIntent`) con un único slot de tipo personalizado (`TextoLibre`), entrenado con frases variadas de distinto largo, y se baja la sensibilidad del `FallbackIntent` para que casi todo llegue al modelo.

---

## 🧩 Desafíos y cómo los resolví

Este proyecto se construyó de forma iterativa, probando en el dispositivo real. Estos fueron los problemas más interesantes:

<details>
<summary><b>1. El Echo no encontraba la skill aunque en el simulador funcionaba</b></summary>

<br>

Revisando el **historial de voz** de Alexa descubrí que el problema no era técnico sino de **reconocimiento de voz**: el nombre de invocación se transcribía como otra cosa que Alexa ya conoce.

| Lo que dije | Lo que entendió Alexa | Resultado |
|---|---|---|
| "abre modo gemini" | "géminis" | Leyó el horóscopo 🙃 |
| "abre cha san" | "abre **shazam**" | Intentó abrir la app de música |
| "abre mi robot" | "abre mi robot" | ✅ Funciona |

**Lección:** el nombre de invocación tiene que ser de palabras comunes del idioma, que no suenen a marcas ni a otras palabras. Antes de cambiarlo conviene probarlo con el **micrófono del simulador** para ver la transcripción.
</details>

<details>
<summary><b>2. El límite de ~8 segundos de Alexa</b></summary>

<br>

Si la skill no responde en unos 8 segundos, Alexa corta la sesión. Las búsquedas web pueden tardar más que eso. Soluciones aplicadas:

- **Timeout propio de 7,3 s** en la llamada HTTP, con un mensaje claro si se supera.
- **Búsqueda web condicional**: solo se activa ante palabras clave (*noticias, hoy, precio, dólar, bitcoin...*). Las preguntas generales van sin búsqueda y responden rápido.
- **Modo de razonamiento desactivado** (`thinking: disabled`) para priorizar la latencia.
- **Respuestas breves** pedidas en el *system prompt*.
</details>

<details>
<summary><b>3. Cambio de proveedor de IA: de Gemini a DeepSeek</b></summary>

<br>

La primera versión usaba la API de **Google Gemini**. Funcionaba para conversación general, pero la búsqueda web (*grounding*) devolvía error con la clave del plan gratuito, así que no podía responder noticias ni datos actuales.

Migré a **DeepSeek**, que ofrece búsqueda web dentro de la API de *chat completions* (solo se cobran los tokens del modelo). Como la lógica de la skill estaba separada de la llamada al proveedor, el cambio se limitó a una función.
</details>

<details>
<summary><b>4. El modelo "no sabía qué hora era"</b></summary>

<br>

Los modelos de lenguaje no tienen reloj. Se resolvió inyectando en el *system prompt* la fecha y hora actual con la zona horaria `America/Argentina/Buenos_Aires` en cada llamada.
</details>

---

## 🚀 Instalación

### Requisitos

- Cuenta de **Amazon Developer** (gratuita) con el mismo email que el Echo.
- Un dispositivo con Alexa (probado en **Echo Dot**) configurado en **Español (Estados Unidos)**.
- Una **API key de DeepSeek** con saldo: [platform.deepseek.com](https://platform.deepseek.com/api_keys).

### Pasos

1. **Crear la skill** en la [Alexa Developer Console](https://developer.amazon.com/alexa/console/ask):
   `Create Skill` → nombre *Mi Robot* → idioma **Spanish (US)** → `Other` → `Custom` → **Alexa-hosted (Node.js)** → `Start from Scratch`.

2. **Modelo de voz:** en `Build → Interaction Model → JSON Editor`, pegar el contenido de
   [`skill-package/interactionModels/custom/es-US.json`](skill-package/interactionModels/custom/es-US.json) → `Save` → `Build skill`.

3. **Código:** en la pestaña `Code`, reemplazar `lambda/index.js` por [`lambda/index.js`](lambda/index.js) y poner la clave en:
   ```js
   const DEEPSEEK_API_KEY = 'PEGA_AQUI_TU_CLAVE';
   ```
   → `Save` → `Deploy`.

4. **Probar:** en `Test`, activar **Development** y escribir *"abre mi robot"*. Luego, en el Echo: **"Alexa, abre mi robot"**.

> ⚠️ **Nunca subas tu API key a GitHub.** Este repositorio contiene un marcador (`PEGA_AQUI_TU_CLAVE`); la clave real se pega solo en la consola de Alexa.

### Extra: abrirla diciendo solo una palabra

Con una **rutina** de la app Alexa (frase de activación → acción *Personalizado* → `abre mi robot`) se puede activar con algo más corto, por ejemplo *"Alexa, robot"*.

---

## ⚙️ Configuración

Todo se ajusta desde las constantes al inicio de [`lambda/index.js`](lambda/index.js):

| Constante | Valor por defecto | Para qué sirve |
|---|---|---|
| `DEEPSEEK_MODEL` | `deepseek-flash` | Modelo de DeepSeek a usar. |
| `TIEMPO_MAX_MS` | `7300` | Tiempo máximo de espera antes de avisar al usuario. |
| `MAX_TURNOS` | `8` | Intercambios que recuerda por conversación. |
| `USAR_BUSQUEDA` | `true` | Activa o desactiva la búsqueda web. |
| `PALABRAS_BUSQUEDA` | lista | Palabras que disparan la búsqueda web. |
| `INSTRUCCIONES` | texto | Personalidad, idioma y estilo de las respuestas. |

---

## 📁 Estructura

```
alexa-mi-robot/
├── lambda/
│   ├── index.js          # Lógica de la skill y llamada a DeepSeek
│   └── package.json      # Dependencias (ask-sdk-core)
├── skill-package/
│   └── interactionModels/custom/
│       └── es-US.json    # Modelo de voz: invocación, intents y slot comodín
├── LICENSE
└── README.md
```

---

## 🛠️ Tecnologías

- **Alexa Skills Kit (ASK)**: modelo de interacción, intents, slots, sesiones.
- **ASK SDK para Node.js** (`ask-sdk-core`): manejo de requests y respuestas.
- **AWS Lambda** (vía Alexa-hosted): backend *serverless*, logs en CloudWatch.
- **DeepSeek API**: *chat completions* compatible con OpenAI, con la herramienta de búsqueda web.
- **SSML / texto para voz**: limpieza del texto antes de sintetizarlo.

---

## 🗺️ Próximos pasos

- [ ] *Progressive responses* de Alexa para avisar "estoy buscando..." mientras llega la respuesta.
- [ ] Guardar la memoria entre sesiones con DynamoDB.
- [ ] Soporte para más idiomas (es-MX, es-ES).
- [ ] Elegir el proveedor de IA (DeepSeek, Gemini, otros) desde una sola variable.

---

## 👤 Autor

**Manuel Rosales Naveda** · [GitHub](https://github.com/skymaul07) · [LinkedIn](https://www.linkedin.com/in/manuel-enrique-rosales-naveda-66744b338)

Si el proyecto te sirvió, ⭐ dejale una estrella al repositorio.

<sub>Proyecto personal, sin relación con Amazon, Google ni DeepSeek. Alexa y Echo son marcas de Amazon.com, Inc.</sub>
