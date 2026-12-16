import { countGraphemes } from "unicode-segmenter/grapheme"
import {
  getValueDisplayName,
  type ActiveValueDefinition,
  type CanonicalValueId,
  type LocalizedValueCopy,
} from "./Value"

const RESULTS_NAME_GRAPHEMES_PER_TRACK = 20

export function getResultsNameTrackSpan(value: ActiveValueDefinition) {
  return value.kind === "custom"
    ? Math.ceil(countGraphemes(value.name) / RESULTS_NAME_GRAPHEMES_PER_TRACK)
    : 1
}

const ENGLISH_VALUE_NAME_WORD_BREAKS: ReadonlyMap<string, string> = new Map([
  ["Acceptance", "Accep\u00adtance"],
  ["Achievement", "Achieve\u00adment"],
  ["Adventure", "Adven\u00adture"],
  ["Attractiveness", "Attrac\u00adtive\u00adness"],
  ["Autonomy", "Auton\u00adomy"],
  ["Commitment", "Com\u00admit\u00adment"],
  ["Compassion", "Com\u00adpas\u00adsion"],
  ["Complexity", "Com\u00adplex\u00adity"],
  ["Compromise", "Com\u00adpro\u00admise"],
  ["Contribution", "Con\u00adtri\u00adbu\u00adtion"],
  ["Cooperation", "Co\u00adoper\u00adation"],
  ["Dependability", "Depend\u00adability"],
  ["Excitement", "Excite\u00adment"],
  ["Faithfulness", "Faith\u00adful\u00adness"],
  ["Forgiveness", "For\u00adgive\u00adness"],
  ["Generosity", "Gen\u00ader\u00ados\u00adity"],
  ["Genuineness", "Gen\u00aduine\u00adness"],
  ["Imagination", "Imag\u00adina\u00adtion"],
  ["Independence", "Inde\u00adpend\u00adence"],
  ["Intelligence", "Intel\u00adli\u00adgence"],
  ["Knowledge", "Knowl\u00adedge"],
  ["Leadership", "Lead\u00ader\u00adship"],
  ["Mindfulness", "Mind\u00adful\u00adness"],
  ["Moderation", "Mod\u00ader\u00adation"],
  ["Monogamy", "Monog\u00adamy"],
  ["Conformity", "Con\u00adform\u00adity"],
  ["Nurturance", "Nur\u00adtur\u00adance"],
  ["Practicality", "Prac\u00adti\u00adcal\u00adity"],
  ["Rationality", "Ration\u00adal\u00adity"],
  ["Responsibility", "Re\u00adspon\u00adsi\u00adbil\u00adity"],
  ["Spirituality", "Spir\u00aditual\u00adity"],
])

const SPANISH_VALUE_NAME_WORD_BREAKS: ReadonlyMap<string, string> = new Map([
  ["Aceptación", "Acep\u00adta\u00adción"],
  ["Atractivo", "Atrac\u00adti\u00advo"],
  ["Autoridad", "Auto\u00adri\u00addad"],
  ["Autonomía", "Auto\u00adno\u00admía"],
  ["Pertenencia", "Per\u00adte\u00adnen\u00adcia"],
  ["Comodidad", "Como\u00addi\u00addad"],
  ["Compromiso", "Com\u00adpro\u00admi\u00adso"],
  ["Compasión", "Com\u00adpa\u00adsión"],
  ["Complejidad", "Com\u00adple\u00adji\u00addad"],
  ["Contribución", "Con\u00adtri\u00adbu\u00adción"],
  ["Cooperación", "Coo\u00adpe\u00adra\u00adción"],
  ["Creatividad", "Crea\u00adti\u00advi\u00addad"],
  ["Curiosidad", "Curio\u00adsi\u00addad"],
  ["Confiabilidad", "Con\u00adfia\u00adbi\u00adli\u00addad"],
  ["Diligencia", "Dili\u00adgen\u00adcia"],
  ["Fidelidad", "Fide\u00adli\u00addad"],
  ["Condición", "Con\u00addi\u00adción"],
  ["Flexibilidad", "Fle\u00adxi\u00adbi\u00adli\u00addad"],
  ["Diversión", "Diver\u00adsión"],
  ["Generosidad", "Gene\u00adro\u00adsi\u00addad"],
  ["Autenticidad", "Auten\u00adti\u00adci\u00addad"],
  ["Crecimiento", "Cre\u00adci\u00admien\u00adto"],
  ["Honestidad", "Hones\u00adti\u00addad"],
  ["Esperanza", "Espe\u00adran\u00adza"],
  ["Imaginación", "Ima\u00adgi\u00adna\u00adción"],
  ["Independencia", "Inde\u00adpen\u00adden\u00adcia"],
  ["Laboriosidad", "Labo\u00adrio\u00adsi\u00addad"],
  ["Integridad", "Inte\u00adgri\u00addad"],
  ["Inteligencia", "Inte\u00adli\u00adgen\u00adcia"],
  ["Intimidad", "Inti\u00admi\u00addad"],
  ["Conocimiento", "Cono\u00adci\u00admien\u00adto"],
  ["Moderación", "Mode\u00adra\u00adción"],
  ["Monogamia", "Mono\u00adga\u00admia"],
  ["Inconformismo", "Incon\u00adfor\u00admis\u00admo"],
  ["Patriotismo", "Pa\u00adtrio\u00adtis\u00admo"],
  ["Popularidad", "Popu\u00adla\u00adri\u00addad"],
  ["Racionalidad", "Racio\u00adna\u00adli\u00addad"],
  ["Responsabilidad", "Res\u00adpon\u00adsa\u00adbi\u00adli\u00addad"],
  ["Seguridad", "Segu\u00adri\u00addad"],
  ["Autoaceptación", "Autoa\u00adcep\u00adta\u00adción"],
  ["Autocontrol", "Auto\u00adcon\u00adtrol"],
  ["Autoestima", "Autoes\u00adti\u00adma"],
  ["Autoconocimiento", "Auto\u00adcono\u00adci\u00admien\u00adto"],
  ["Sexualidad", "Sexua\u00adli\u00addad"],
  ["Sencillez", "Sen\u00adci\u00adllez"],
  ["Espiritualidad", "Espi\u00adri\u00adtua\u00adli\u00addad"],
  ["Estabilidad", "Esta\u00adbi\u00adli\u00addad"],
  ["Tolerancia", "Tole\u00adran\u00adcia"],
  ["Tradición", "Tra\u00addi\u00adción"],
])

const VALUE_NAME_WORD_BREAKS = new Map([
  ["en", ENGLISH_VALUE_NAME_WORD_BREAKS],
  ["es", SPANISH_VALUE_NAME_WORD_BREAKS],
])

const CATALOG_HEADING_WORD_BREAKS = new Map([
  ["en", new Map([["Dependability", "De\u00adpend\u00adability"]])],
  ["es", new Map([["Autoestima", "Au\u00adtoes\u00adti\u00adma"]])],
])

export function getWrappableValueDisplayName(
  value: ActiveValueDefinition,
  translations?: ReadonlyMap<CanonicalValueId, LocalizedValueCopy>,
  languageTag = "en-US",
  layout: "standard" | "catalog" = "standard",
): string {
  const name = getValueDisplayName(value, translations)
  const language = languageTag.split("-")[0]
  const wordBreaks = VALUE_NAME_WORD_BREAKS.get(language)
  const headingBreaks =
    layout === "catalog" ? CATALOG_HEADING_WORD_BREAKS.get(language) : undefined
  return value.kind === "canonical" && wordBreaks
    ? name.replace(
        /\p{L}+/gu,
        (word) => headingBreaks?.get(word) ?? wordBreaks.get(word) ?? word,
      )
    : name
}
