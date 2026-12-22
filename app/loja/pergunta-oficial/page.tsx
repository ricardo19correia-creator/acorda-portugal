import { redirect } from 'next/navigation'

/** A criação de novas perguntas oficiais deixou de fazer parte da loja. */
export default function OfficialQuestionPage() {
  redirect('/loja')
}
