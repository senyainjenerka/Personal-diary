const prompts = require('../data/reflectionPrompts');

function choosePrompt(history, seedOrRandom = Math.random) {
  const unused = prompts.filter((question) => !history.includes(question));
  if (!unused.length) return null;
  if (typeof seedOrRandom === 'function') {
    return unused[Math.floor(seedOrRandom() * unused.length)];
  }
  let hash = 0;
  for (const character of String(seedOrRandom)) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return unused[hash % unused.length];
}

module.exports = { prompts, choosePrompt };
