# Hair Rafa

Requer Node.js 24. Execute `npm install`, `npm run build` e depois `npm start`. Abra o endereço mostrado na linha `Site listener`. No Windows, `Abrir_Hair_Rafa.cmd` executa o build e abre o site no navegador.

Para aceder ao painel em `/admin`, defina `HAIR_RAFA_ADMIN_PASSWORD` com uma senha forte antes de iniciar.

## Banco de dados

Com as variáveis `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` e `DB_PASSWORD` definidas (o Hostinger cria todas ao configurar o banco do site), o site usa MySQL. Sem elas, usa o arquivo local `hair-rafa.sqlite`. As tabelas são criadas sozinhas na primeira execução: `settings`, `services`, `cards`, `photos`, `images` (as fotos enviadas), `appointments`, `customers` e `expenses`.

Na primeira execução com um banco vazio, o site copia os dados salvos por versões anteriores em `hair-rafa.sqlite` (tabela `state`). O arquivo antigo não é alterado. Cada reserva é verificada e gravada dentro de uma transação com bloqueio, então dois clientes nunca ficam com o mesmo horário, mesmo com vários processos.

O teste `node check-local.mjs`, executado após o build, usa SQLite em memória. Para testar com MySQL, defina as variáveis `DB_*` apontando para um banco vazio.

Em **Galeria**, selecione a foto e marque **Publicar na galeria** para exibi-la imediatamente. Em **Cortes**, edite as seis opções iniciais, crie novas categorias pelo campo Categoria ou exclua cards. Você pode subir uma foto no próprio card ou escolher uma foto da galeria. A primeira foto publicada na galeria substitui a imagem ilustrativa da capa.

Na aba Agenda, use as setas para mudar de mês e toque em um dia para ver os compromissos. Os pontos indicam dias com reservas ou bloqueios. Abra Bloquear um horário para registrar indisponibilidade.

No Hostinger, configure `npm run build` como comando de build e `app.js` como ficheiro de entrada. Cada envio para a branch `main` gera um novo deploy. Os dados ficam no MySQL do Hostinger, fora da pasta do site, por isso não se perdem num novo deploy. O usuário do painel é `admin`.

Para o carrossel mostrar sozinho as publicações mais recentes, gere um token do perfil profissional @hairrafa na Meta for Developers (Instagram Login, permissão instagram_business_basic) e cole-o no painel em **Ajustes › Instagram · feed automático**. Também é possível usar a variável INSTAGRAM_ACCESS_TOKEN no servidor; o token colado no painel tem prioridade. O site mostra as 12 publicações mais recentes (fotos, reels pela capa e carrosséis pela primeira imagem), atualiza o cache a cada 10 minutos e renova o token a cada 7 dias, antes de ele expirar. Sem token, o site mostra as publicações escolhidas em **Instagram · escolher publicações**.

No painel, abra Cortes, escolha o corte e edite Duração do corte (minutos). Reservas já confirmadas conservam a duração original.

Na página pública, o cliente escolhe o serviço e vê um calendário: só os dias com horários livres podem ser tocados, e ao escolher um dia aparecem apenas os horários disponíveis (manhã, tarde e noite). O celular é obrigatório e é guardado no formato internacional (+55…), com o consentimento para mensagens pelo WhatsApp. Na **Agenda**, cada reserva confirmada tem o botão "Confirmar pelo WhatsApp", que abre uma mensagem pronta para o cliente.

## Confirmação pelo WhatsApp

Com o **WhatsApp do salão** preenchido em **Ajustes**, a reserva de um cliente novo fica **Pendente**: o horário fica guardado por 30 minutos e o cliente recebe um código de 4 dígitos e o botão "Confirmar pelo WhatsApp", que abre uma mensagem pronta para o salão. Na **Agenda**, a seção **Aguardando confirmação** mostra cada pedido com o código e o tempo restante. Confira se a mensagem chegou do mesmo número, com o mesmo código, e toque em **Confirmar**. Sem confirmação, o pedido vira **Expirado** e o horário volta a ficar livre; ainda é possível confirmá-lo se ninguém tiver ocupado o horário. Clientes com pelo menos um atendimento **Concluído** são confirmados na hora. Sem o WhatsApp do salão, todas as reservas são confirmadas na hora, como antes.

Proteções: cada celular pode ter no máximo 2 agendamentos em aberto; cada conexão pode criar até 3 reservas e fazer até 10 tentativas por hora; um campo escondido detecta robôs; e **Bloquear número**, em qualquer agendamento, impede novas reservas daquele celular (desbloqueie em **Ajustes › Números bloqueados**). Para ativar o Cloudflare Turnstile, crie um widget gratuito no painel da Cloudflare e defina `TURNSTILE_SITE_KEY` e `TURNSTILE_SECRET` nas variáveis do servidor.
