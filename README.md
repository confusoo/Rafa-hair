# Hair Rafa

Requer Node.js 24. Execute `npm run build` e depois `npm start`. Abra o endereço mostrado na linha `Site listener`. No Windows, `Abrir_Hair_Rafa.cmd` executa o build e abre o site no navegador.

Para aceder ao painel em `/admin`, defina `HAIR_RAFA_ADMIN_PASSWORD` com uma senha forte antes de iniciar. O arquivo `hair-rafa.sqlite` guarda os dados locais. O teste `node check-local.mjs`, executado após o build, usa uma base em memória.

Em **Galeria**, selecione a foto e marque **Publicar na galeria** para exibi-la imediatamente. Em **Cortes**, edite as seis opções iniciais, crie novas categorias pelo campo Categoria ou exclua cards. Você pode subir uma foto no próprio card ou escolher uma foto da galeria. A primeira foto publicada na galeria substitui a imagem ilustrativa da capa.

Na aba Agenda, use as setas para mudar de mês e toque em um dia para ver os compromissos. Os pontos indicam dias com reservas ou bloqueios. Abra Bloquear um horário para registrar indisponibilidade.

No Hostinger, configure `npm run build` como comando de build e `app.js` como ficheiro de entrada. O servidor Node usa SQLite. Em hospedagens com o Worker e D1, aplique a migração em `drizzle/` e configure `ADMIN_PASSWORD` e `SESSION_SECRET`. `ADMIN_USER` é opcional e tem valor padrão `admin`.

Para ativar o carrossel, configure INSTAGRAM_ACCESS_TOKEN no ambiente do servidor com um token autorizado pelo perfil profissional @hairrafa via Instagram Login e permissão instagram_business_basic. Reinicie o servidor. O feed exibe até 12 fotos e atualiza o cache a cada 10 minutos quando há visitas. Sem acesso, o site mostra um link para o perfil.

No painel, abra Cortes, escolha o corte e edite Duração do corte (minutos). Reservas já confirmadas conservam a duração original.

Na página pública, o cliente escolhe o serviço e vê um calendário: só os dias com horários livres podem ser tocados, e ao escolher um dia aparecem apenas os horários disponíveis (manhã, tarde e noite). O celular é obrigatório e é guardado no formato internacional (+55…), com o consentimento para mensagens pelo WhatsApp. Em **Ajustes**, preencha **WhatsApp do salão** para que o cliente veja o botão "Enviar confirmação pelo WhatsApp" após reservar. Na **Agenda**, cada reserva confirmada tem o botão "Confirmar pelo WhatsApp", que abre uma mensagem pronta para o cliente.
