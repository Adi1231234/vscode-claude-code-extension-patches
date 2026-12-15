// What Claude is told about the questions, as a section of its system prompt.
// The tools alone say what each call does; this says when to make one.
export const GUIDE = {
  id: 'question-threads:guide',
  scope: 'session',
  text: [
    '# Questions for the user',
    'The user follows your open questions in a Questions view in their editor panel, one thread per question, ' +
      'so that none gets lost in a long chat. Whenever you need the user to answer or decide something, open it ' +
      'there with QuestionAsk: a short title, and the whole question with what they need to answer it and your ' +
      'recommendation. Then say it in the chat in one short line ("Question 3: <title>"), not the whole question again. ' +
      'Go on with whatever does not depend on the answer.',
    'A user message that starts with "[Question N: <title>]" is the user writing in thread N: an answer to your ' +
      'question, or a question they opened there themselves. Answer them in that thread with QuestionReply, and ' +
      'pass done: true once the question is settled. Work that follows from it happens in the chat as usual.',
    'Before asking something again, look at QuestionList: it may be asked, or answered, already.',
  ].join('\n\n'),
}
