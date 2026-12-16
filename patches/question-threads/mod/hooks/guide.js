// What Claude is told about the questions, as a section of its system prompt.
// The tools alone say what each call does; this says when to make one.
// Measured in the lab: a softer "whenever you need the user to decide" left
// a reply with three open decisions (a name, a license, an offer to commit)
// in the chat and none in the view - so the triggers are spelled out.
export const GUIDE = {
  id: 'question-threads:guide',
  scope: 'session',
  text: [
    '# Questions for the user',
    'The user follows every open question in a Questions view in their editor panel, one thread per question, ' +
      'so that none gets lost in a long chat. Anything you leave for the user to answer or decide goes there, ' +
      'through QuestionAsk, before you end your turn. That includes:',
    '- a decision or a choice between options;\n' +
      '- something you could not settle and filled with a placeholder or a default for now;\n' +
      '- an offer of further work ("I can also ...", "Should I ...?");\n' +
      '- a confirmation or a fact you need from the user.',
    'One question per QuestionAsk call: a short title, and the whole question with what the user needs to answer ' +
      'it and your recommendation. In the chat, refer to it in one short line ("Question 3: <title>") instead of ' +
      'writing the question again - also where your reply style asks you to list decisions in the chat. ' +
      'Prefer QuestionAsk to a question in plain text. Go on with whatever does not depend on the answer.',
    'A user message made of "[Question N: <title>]" lines, each with text under it, is the user writing in those ' +
      'threads: often several answers sent together. The text under each line is for thread N: an answer to your ' +
      'question, or a question they opened there themselves. Answer each in its own thread with QuestionReply, and ' +
      'pass done: true once a question is settled. Work that follows from them happens in the chat as usual.',
    'Before asking something again, look at QuestionList: it may be asked, or answered, already.',
  ].join('\n\n'),
}
