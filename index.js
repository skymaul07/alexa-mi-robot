// Skill "Mi Robot" para Alexa (Alexa-hosted, Node.js) — usa DeepSeek
// Reemplaza TODO el contenido de lambda/index.js con este archivo.

const Alexa = require('ask-sdk-core');
const https = require('https');

// ===== CONFIGURACIÓN =====
// Pegá acá tu clave de DeepSeek (https://platform.deepseek.com/api_keys).
// No compartas este archivo con nadie una vez que tenga tu clave.
const DEEPSEEK_API_KEY = 'PEGA_AQUI_TU_CLAVE';
const DEEPSEEK_MODEL = 'deepseek-flash';
// Alexa espera unos 8 segundos como máximo; cortamos antes para avisarte.
const TIEMPO_MAX_MS = 7300;
// Cuántos intercambios recuerda dentro de una misma conversación.
const MAX_TURNOS = 8;
// Búsqueda en internet: solo se activa cuando la pregunta lo necesita
// (noticias, precios, "hoy", etc.), así las demás respuestas son rápidas.
const USAR_BUSQUEDA = true;
const PALABRAS_BUSQUEDA = [
  'noticia', 'hoy', 'ayer', 'ahora', 'actual', 'último', 'ultimo', 'última', 'ultima',
  'precio', 'cotiza', 'cuánto está', 'cuanto esta', 'cuánto vale', 'cuanto vale',
  'dólar', 'dolar', 'bitcoin', 'btc', 'bolsa', 'mercado', 'clima', 'pronóstico', 'pronostico',
  'resultado', 'partido', 'ganó', 'gano', 'esta semana', 'este mes', 'buscá', 'busca',
  'internet', 'reciente', 'lanzamiento', 'elecciones',
];

const INSTRUCCIONES =
  'Sos un asistente que responde a través de un parlante inteligente. ' +
  'Respondé siempre en español rioplatense, en texto plano para leer en voz alta: ' +
  'sin markdown, sin asteriscos, sin listas con viñetas, sin emojis, sin direcciones web y sin citar fuentes entre corchetes. ' +
  'Sé breve: de dos a cuatro oraciones, salvo que te pidan más detalle.';

const DESPEDIDA = 'Listo, saliste de Mi Robot. Ya estás con Alexa.';
const REPREGUNTA = '¿Algo más? Para volver a Alexa, decí: chau robot.';

// ===== DEEPSEEK =====
function necesitaBusqueda(texto) {
  if (!USAR_BUSQUEDA) return false;
  const t = texto.toLowerCase();
  return PALABRAS_BUSQUEDA.some((p) => t.includes(p));
}

function preguntarADeepSeek(historial, buscar) {
  return new Promise((resolve, reject) => {
    const ahora = new Date().toLocaleString('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      dateStyle: 'full',
      timeStyle: 'short',
    });
    const payload = {
      model: DEEPSEEK_MODEL,
      thinking: { type: 'disabled' },
      messages: [
        { role: 'system', content: INSTRUCCIONES + ' Fecha y hora actual en Buenos Aires: ' + ahora + '.' },
        ...historial,
      ],
      stream: false,
    };
    if (buscar) payload.tools = [{ type: 'deepseek_web_search' }];
    const body = JSON.stringify(payload);

    const req = https.request(
      {
        hostname: 'api.deepseek.com',
        path: '/chat/completions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Authorization: 'Bearer ' + DEEPSEEK_API_KEY,
        },
        timeout: TIEMPO_MAX_MS,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          if (res.statusCode !== 200) {
            return reject(new Error(`DeepSeek ${res.statusCode}: ${data.trim().slice(0, 500)}`));
          }
          try {
            const json = JSON.parse(data.trim());
            const texto =
              (json.choices && json.choices[0] && json.choices[0].message &&
                json.choices[0].message.content) || '';
            resolve(String(texto).trim());
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// Limpia el texto para que Alexa lo pueda leer sin errores.
function paraVoz(texto) {
  return texto
    .replace(/\[[^\]]*\]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*#_`>]/g, '')
    .replace(/&/g, ' y ')
    .replace(/</g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ===== HANDLERS =====
const LaunchRequestHandler = {
  canHandle(h) {
    return Alexa.getRequestType(h.requestEnvelope) === 'LaunchRequest';
  },
  handle(h) {
    h.attributesManager.setSessionAttributes({ historial: [] });
    return h.responseBuilder
      .speak('Mi Robot activado. Preguntame lo que quieras. Para volver a Alexa, decí: chau robot.')
      .reprompt('Te escucho. ¿Qué querés preguntar?')
      .getResponse();
  },
};

const PreguntaIntentHandler = {
  canHandle(h) {
    return (
      Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(h.requestEnvelope) === 'PreguntaIntent'
    );
  },
  async handle(h) {
    const pregunta = Alexa.getSlotValue(h.requestEnvelope, 'pregunta');
    if (!pregunta) {
      return h.responseBuilder
        .speak('No te escuché bien. ¿Me lo repetís?')
        .reprompt('¿Qué querés preguntar?')
        .getResponse();
    }

    const attrs = h.attributesManager.getSessionAttributes();
    const historial = attrs.historial || [];
    historial.push({ role: 'user', content: pregunta });

    let respuesta;
    try {
      respuesta = await preguntarADeepSeek(historial, necesitaBusqueda(pregunta));
      if (!respuesta) respuesta = 'No obtuve respuesta. Probá preguntarlo de otra forma.';
      historial.push({ role: 'assistant', content: respuesta });
    } catch (e) {
      console.log('Error con DeepSeek:', e.message);
      historial.pop(); // la pregunta no tuvo respuesta; no la guardamos
      respuesta = e.message === 'timeout'
        ? 'La respuesta tardó demasiado. Probá con una pregunta más corta o más concreta.'
        : 'Hubo un problema al hablar con DeepSeek. Revisá la clave y el saldo de tu cuenta.';
    }

    attrs.historial = historial.slice(-MAX_TURNOS * 2);
    h.attributesManager.setSessionAttributes(attrs);

    return h.responseBuilder
      .speak(paraVoz(respuesta))
      .reprompt(REPREGUNTA)
      .getResponse();
  },
};

const FallbackIntentHandler = {
  canHandle(h) {
    return (
      Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(h.requestEnvelope) === 'AMAZON.FallbackIntent'
    );
  },
  handle(h) {
    return h.responseBuilder
      .speak('No llegué a entender eso. ¿Me lo decís de otra manera?')
      .reprompt(REPREGUNTA)
      .getResponse();
  },
};

const HelpIntentHandler = {
  canHandle(h) {
    return (
      Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(h.requestEnvelope) === 'AMAZON.HelpIntent'
    );
  },
  handle(h) {
    return h.responseBuilder
      .speak('Estás hablando con Mi Robot. Preguntame cualquier cosa. Para volver a Alexa, decí: chau robot.')
      .reprompt('¿Qué querés preguntar?')
      .getResponse();
  },
};

const SalirIntentHandler = {
  canHandle(h) {
    if (Alexa.getRequestType(h.requestEnvelope) !== 'IntentRequest') return false;
    const n = Alexa.getIntentName(h.requestEnvelope);
    return n === 'SalirIntent' || n === 'AMAZON.StopIntent' || n === 'AMAZON.CancelIntent' ||
      n === 'AMAZON.NavigateHomeIntent';
  },
  handle(h) {
    return h.responseBuilder.speak(DESPEDIDA).withShouldEndSession(true).getResponse();
  },
};

const SessionEndedRequestHandler = {
  canHandle(h) {
    return Alexa.getRequestType(h.requestEnvelope) === 'SessionEndedRequest';
  },
  handle(h) {
    return h.responseBuilder.getResponse();
  },
};

const ErrorHandler = {
  canHandle() {
    return true;
  },
  handle(h, error) {
    console.log('Error:', error && error.message);
    return h.responseBuilder
      .speak('Algo salió mal. ¿Lo intentamos de nuevo?')
      .reprompt(REPREGUNTA)
      .getResponse();
  },
};

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    SalirIntentHandler,
    PreguntaIntentHandler,
    HelpIntentHandler,
    FallbackIntentHandler,
    SessionEndedRequestHandler
  )
  .addErrorHandlers(ErrorHandler)
  .lambda();
