// Questions OSIMO asks out loud, and the spoken (or typed) answers it takes,
// so a pause or "Did that work?" needs no click. A card names its two
// buttons; an answer picks one of them by meaning, never a new step.
const plain = (text) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const yes =
  /^(?:yes|yeah|yep|yup|sure|ok|okay|alright|right|correct|please|do it|go|go on|go ahead|proceed|continue|carry on|keep going|look again|try again|again|retry)\b/;
const no =
  /^(?:no|nope|nah|stop|cancel|never mind|nevermind|leave it|forget it|dismiss|close|thats fine|its fine|that worked|it worked|it did|done|all good)\b/;
const worked =
  /\b(?:it worked|that worked|it did|all good|its done|looks good)\b/;
const again =
  /\b(?:look again|try again|again|retry|carry on|continue|didnt|did not|it didnt|no it)\b/;

// The kind of question a card asks, from its buttons.
function kindOf(card) {
  if (!card) return null;
  const acts = [card.left?.act, card.right?.act];
  if (card.id === "unsure" && acts.includes("carry")) return "worked";
  if (acts.includes("carry")) return "carry";
  if (acts.includes("retry")) return "retry";
  return null;
}
// What OSIMO says out loud for a card.
function question(card, tr = (t) => t) {
  const kind = kindOf(card);
  const said = [card?.title, card?.text].filter(Boolean).join(". ");
  if (kind === "worked")
    return `${said} ${tr("Say yes if it worked, or say look again.")}`;
  if (kind === "carry")
    return `${said} ${tr("Should I carry on? Say yes or stop.")}`;
  if (kind === "retry")
    return `${said} ${tr("Should I try again? Say yes or no.")}`;
  return said;
}
// The button an answer means, or null when it isn't an answer.
function answer(card, text) {
  const kind = kindOf(card);
  if (!kind) return null;
  const said = plain(text);
  if (!said || said.split(" ").length > 6) return null;
  const right = card.right?.act;
  const left = card.left?.act ?? "dismiss";
  if (kind === "worked") {
    if (worked.test(said) || /^(?:yes|yeah|yep|yup|ok|okay)\b/.test(said))
      return /\bnot\b|didnt/.test(said) ? right : left;
    if (again.test(said) || /^(?:no|nope|nah)\b/.test(said)) return right;
    if (no.test(said)) return left;
    return null;
  }
  if (no.test(said) && !/^(?:no )?(?:carry on|continue|go on)\b/.test(said))
    return left;
  if (yes.test(said)) return right;
  return null;
}
module.exports = { answer, question, kindOf };
