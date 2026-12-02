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

Na página pública, o cliente escolhe o serviço e vê um calendário: só os dias com horários livres podem ser tocados, e ao escolher um dia aparecem apenas os horários disponíveis (manhã, tarde e noite). O celular é obrigatório e é guardado no formato internacional (+55…), com o consentimento para mensagens pelo WhatsApp. Em **Ajustes**, preencha **WhatsApp do salão** para que o cliente veja o botão "Enviar confirmação pelo WhatsApp" após reservar. Na **Agenda**, cada reserva confirmada tem o botão "Confirmar pelo WhatsApp", que abre uma mensagem pronta para o cliente.
