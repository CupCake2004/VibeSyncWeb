/* Lucrătorul filtrului de nuditate (backend/amintiri/moderare.js): încarcă TensorFlow.js și modelul NSFWJS și clasifică
   pozele pe un fir separat. Înainte rula în pagină și, pe telefon, aplicația îngheța câteva secunde după fiecare poză.
   Primește { id, image: ImageData 224 × 224 } (fără image = doar încarcă modelul) și răspunde { id, scores } sau { id, error }. */
"use strict";

const TF = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
const NSFW = "https://cdn.jsdelivr.net/npm/nsfwjs@2.4.2/dist/nsfwjs.min.js";
/* Adresa implicită a modelului (pe S3) nu mai răspunde: îl luăm din depozitul NSFWJS, prin CDN. */
const MODEL = "https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@master/models/mobilenet_v2/";

let model = null;
function ready() {
  if (!model) {
    model = (async () => { importScripts(TF, NSFW); return self.nsfwjs.load(MODEL, { size: 224 }); })();
    model.catch(() => { model = null; });
  }
  return model;
}

self.onmessage = async ({ data: { id, image } }) => {
  try {
    const net = await ready();
    const scores = image ? Object.fromEntries((await net.classify(image)).map(item => [item.className, item.probability])) : null;
    self.postMessage({ id, scores });
  } catch (error) { self.postMessage({ id, error: String(error?.message || error) }); }
};
