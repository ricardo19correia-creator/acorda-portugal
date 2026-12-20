// Always reject submissions from old links or cached copies of the form.
// Existing enrolment data remains available through the private admin route.
export function POST() {
  return Response.json({ error: 'As inscrições públicas estão encerradas.' }, {
    status: 410,
    headers: { 'Cache-Control': 'no-store' },
  })
}
