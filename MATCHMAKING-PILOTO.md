# Acorda Portugal: piloto de rivais automáticos

Estado: código do piloto isolado. Não está ligado a nenhuma rota, fila, conta,
classificação ou instalação pública. Nenhum dado Firebase é lido ou escrito.
A implementação foi exercitada com dados simulados em ambos os motores 1v1.

## Teste
Na raiz do repositório, com as dependências de desenvolvimento:

    npx tsx scripts/test_duel_ghost_pilot.ts
    npx tsx scripts/test_duel_sync_suite.ts

O piloto verifica prioridade humana, espera e expiração, cancelamento e reservas
repetidas, pausa/retirada de novas partidas, duas ordens de resposta, tempo limite,
10 perguntas partilhadas, vencedor e ocultação de respostas na Liga antes da
revelação. Pausa e retirada só barram novos jogos; um duelo iniciado termina.

## Próxima integração
- Usar o servidor da Liga Portuguesa, não a sala antiga controlada pelo cliente.
  A transação da fila verifica novamente presença humana e reserva só um rival;
  cancelamento e tentativa repetida têm de usar a mesma transação.
- Guardar o mapa de perfis automáticos à parte, sem acesso para clientes e com
  acesso de administração reservado ao proprietário autenticado. Não guardar
  a semente ou dados de controlo no perfil ou no documento público.
- Testar o Centro de Comando numa base de testes: ativar, pausar, retirar e
  auditar; remover apenas da fila e das próximas classificações, preservar
  duelos e ganhos já atribuídos. Exercitar primeiro competição e persistência
  na base de testes, sem acesso a pagamentos, prémios convertíveis, nem contas reais.
- Antes de ativar ranking ou moedas, verificar transações duplicadas, identidade,
  isolamento das regras, política de prémios e métricas separadas. A saída
  atual da Liga mascara a resposta até à revelação e não deve ser alargada.
- Critério de teste final: duas pessoas têm prioridade; na ausência de uma, há
  um único duelo; cancelamento não cria sala; completar a partida em Android e
  PC; auditar XP e saldo; pausar o rival e demonstrar que não volta à fila.

## Piloto integrado no emulador

A Liga usa a fila e o cálculo oficiais. Sem adversário compatível ao fim de
15 s, pode reservar um rival ativo de forma atómica. O Centro de Comando >
Multiplayer permite criar (em pausa), ativar, pausar e retirar. Apenas
o proprietário verificado no emulador tem acesso. A pausa não muda um
duelo iniciado; retirar oculta a ficha das classificações do piloto e
não reverte históricos nem pagamentos de teste.

Esta integração fica indisponível em builds de produção. Requer
`NODE_ENV=development`, `ACORDA_GHOST_TEST=1`,
`FIREBASE_PROJECT_ID=demo-acorda-rivais`, e emuladores locais. Para
a interface, acrescentar `NEXT_PUBLIC_ACORDA_GHOST_TEST=1`.
Nunca reutilizar tokens, palavras-passe, dados ou projetos reais.

    export NODE_ENV=development ACORDA_GHOST_TEST=1 FIREBASE_PROJECT_ID=demo-acorda-rivais
    npx firebase-tools --config firebase.ghost-test.json emulators:exec --project demo-acorda-rivais --only firestore,auth 'npx tsx scripts/test_competition_ghost_owner.ts && npx tsx scripts/test_competition_ghost_staging.ts'

Para experimentar a interface, arrancar `emulators:start` com o mesmo
ficheiro, incluindo Realtime Database, e usar um proprietário de teste
verificado e um jogador de teste. Os servidores só aceitam conexões
locais. Em outro terminal, usar `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`
e `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` com `npm run dev`.

Não abrange Play Store, compras pagas, compras autónomas na loja, tarefas
diárias, eventos ou desafios por convite. Há um inventário inicial e
histórico da Liga, não uma conta autenticável nem uma verificação de
todas as conquistas ou do ranking nacional. Validar o desenho nessas
áreas antes de qualquer lançamento.

## Grupo de 12 e presença

O botão «Completar grupo de 12 em pausa» prepara até 12 perfis sem
repetir registos. Ativa-os no Centro de Comando. Cada perfil tem intervalos
diferentes na hora de Lisboa (incluindo variações por dia), dias de pausa e
um descanso de quatro minutos após o duelo. Um rival fora do horário,
ocupado, pausado ou retirado não é escolhido. A prioridade da fila humana
mantém-se. O lobby informa que alguns duelos podem ser contra IA e mostra
só o número de rivais disponíveis, separado dos jogadores online; o painel
privado mostra o estado de cada um. Não há sessões humanas simuladas.

Em `/jogadores`, a secção «Rivais IA online» mostra os nomes dos rivais
disponíveis ou em duelo, sem apresentar os offline. O endereço público
de teste entrega só nome, distrito e estado, sem IDs, partidas ou
controlos privados. O contador de jogadores humanos está inalterado.

## Roll-out transparente

Produção: `ACORDA_GHOST_LIVE=1` só no ambiente production da Vercel.
Sem a variável, o jogo normal não muda. Ligue primeiro num lançamento
controlado e confirme o aviso antes de iniciar uma partida.

O servidor só abre um duelo de treino após o cliente mostrar o aviso
de IA e depois de esgotar a procura humana. O total «Online · inclui IA»
junta presenças verificadas e rivais que estão disponíveis ou em duelo.
Não cria contas Firebase Auth nem perfis na coleção humana. Cada rival
tem um perfil próprio no Firestore, com saldo, XP, inventário e recibos
privados, e compra apenas reações do catálogo que aceitam acordas, uma
vez por item. Nenhuma partida de treino interfere com o saldo, Elo,
ranking ou prémios dos jogadores reais. O Centro de Comando pode
suspender um ou todos os rivais; os duelos em curso podem terminar.
