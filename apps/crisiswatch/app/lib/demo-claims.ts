// DEMO DATA: the only claims this portfolio build can answer. Each source is a
// real page; snippets are short paraphrases, not quotes.
export const PREPARED_CLAIMS = [
  {
    id: 1,
    claim: "NASA said a 7.8 magnitude earthquake will hit Delhi tomorrow 😱",
    verdict: "FALSE",
    confidence: 98,
    explanation: "Nobody can predict the day, place and size of an earthquake. A message that does is not a real warning.",
    explanation_hindi: "भूकंप का दिन, स्थान और तीव्रता पहले से कोई नहीं बता सकता। ऐसा दावा करने वाला संदेश असली चेतावनी नहीं है।",
    correction: "Earthquakes cannot be predicted. Do not forward this.",
    evidence: [
      { source: "Wikipedia: Earthquake prediction", url: "https://en.wikipedia.org/wiki/Earthquake_prediction", reliability: 0.7, snippet: "No method has yet given a successful prediction from first principles." },
    ],
  },
  {
    id: 2,
    claim: "5G towers are making people sick",
    verdict: "FALSE",
    confidence: 96,
    explanation: "5G radio signals kept within international exposure limits are not expected to cause harm.",
    explanation_hindi: "अंतरराष्ट्रीय सीमा के भीतर 5G रेडियो संकेतों से नुकसान की आशंका नहीं है।",
    correction: "5G within safety limits does not make people sick.",
    evidence: [
      { source: "ICNIRP: 5G", url: "https://www.icnirp.org/en/applications/5g/index.html", reliability: 0.95, snippet: "5G exposure within the ICNIRP 2020 guidelines will not cause harm." },
    ],
  },
  {
    id: 3,
    claim: "Boiling water during a flood makes it safer to drink",
    verdict: "TRUE",
    confidence: 95,
    explanation: "Boiling is the best way to kill germs. It does not remove fuel or chemicals, so use bottled water if those may be present.",
    explanation_hindi: "उबालने से कीटाणु मरते हैं। रसायन या ईंधन मिले पानी के लिए बोतलबंद पानी इस्तेमाल करें।",
    correction: "Boil flood-affected water for germs. Boiling does not remove chemicals.",
    evidence: [
      { source: "CDC: How to Make Water Safe in an Emergency", url: "https://www.cdc.gov/water-emergency/about/index.html", reliability: 0.95, snippet: "Boiling is the best way to kill germs in water." },
    ],
  },
  {
    id: 4,
    claim: "Stand in a doorway during an earthquake, it is the safest spot",
    verdict: "MOSTLY FALSE",
    confidence: 93,
    explanation: "In modern homes a doorway is no stronger than the rest of the house. Drop, cover and hold on instead.",
    explanation_hindi: "आधुनिक घरों में दरवाज़े की चौखट बाकी घर से मज़बूत नहीं होती। झुकें, ढकें और पकड़े रहें।",
    correction: "Drop, cover and hold on. Skip the doorway.",
    evidence: [
      { source: "Earthquake Country Alliance: Drop, Cover, and Hold On", url: "https://www.earthquakecountry.org/dropcoverholdon/", reliability: 0.9, snippet: "Doorways are no stronger than other parts of a modern house, so do not stand in one." },
      { source: "Ready.gov: Earthquakes", url: "https://www.ready.gov/earthquakes", reliability: 0.95, snippet: "If you are inside, stay there and avoid doorways." },
    ],
  },
];

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Exact wording only (case and punctuation ignored): a near match could flip the meaning.
export function findPrepared(claim: string) {
  const wanted = normalise(claim);
  return PREPARED_CLAIMS.find(c => normalise(c.claim) === wanted);
}
