# A Tua Pergunta Oficial — piloto para a loja web

Preço de lançamento: **2,99 € por publicação**. Não é uma subscrição,
não gasta acordas e não dá XP, prémios ou vantagens no ranking.
Enviar, consultar a prévia e jogar as perguntas da comunidade é grátis.

1. Jogador autenticado: Loja → Destaques → A Tua Pergunta Oficial.
2. Centro de Comando → Perguntas: confirmar o facto, a fonte, as
   respostas, o nome público e a imagem antes de enviar a prévia.
3. O autor pode cancelar antes de abrir o pagamento. Se aceitar a prévia,
   o Stripe recolhe os dados do cartão, não o jogo.
4. Apenas a confirmação do Stripe publica a revisão paga e regista o
   pagamento. O regresso à loja por si só não publica nada.
5. Cada jogador autenticado responde uma vez. O autor vê participações
   e percentagem de respostas certas.

## Prévia técnica, não ativa em produção

- Em prévia isolada, usar Firebase de teste e Stripe em modo de teste.
  Não reutilizar as coleções de produção para testes.
- Ligar `NEXT_PUBLIC_OFFICIAL_QUESTIONS_ENABLED=1` só na prévia.
  Usar `OFFICIAL_QUESTION_STRIPE_CHECKOUT=test`,
  `STRIPE_SECRET_KEY` de **teste** e
  `OFFICIAL_QUESTION_CHECKOUT_ORIGIN` com a origem HTTPS estável da prévia
  (sem barra final). Não adicionar segredos ao repositório.
- Na prévia, ligar o webhook dedicado
  `/api/webhooks/official-question-stripe` aos eventos
  `checkout.session.completed` e `checkout.session.expired`.
  Guardar o segredo correspondente em `OFFICIAL_QUESTION_STRIPE_WEBHOOK_SECRET`.
- Testar com dois jogadores e um moderador: proposta, revisão, cobrança de
  teste, regresso interrompido, recuperação, entrega repetida, expiração,
  chaves de modo errado, estatísticas e desistência antes do checkout.
  Confirmar que os saldos e o ranking não mudam.
- Antes de ativar cobranças reais, confirmar conta Stripe ativa, impostos,
  recibos, condições de venda, reembolsos, reconciliação de pagamentos e
  moderação/denúncias. Confirmar também a recuperação de sessões em que a
  tentativa inicial falha antes de devolver o identificador.
- A versão distribuída pela Google Play não abre o checkout Stripe;
  uma compra dentro da app requer integração e testes Android separados.
