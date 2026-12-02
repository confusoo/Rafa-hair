# Hair Rafa

Requer Node.js 24. Dentro da pasta extra�da, execute `npm start`. Abra o endere�o Site ou Painel que aparece no terminal. Em caso de conflito, o inicializador procura outra porta.

No painel local, entre com usu�rio `admin` e senha `admin`. Para usar outra senha, defina `HAIR_RAFA_ADMIN_PASSWORD` antes de iniciar. A demonstra��o local s� escuta no endere�o de loopback. Para atualizar uma instala��o existente, feche o servidor e extraia os arquivos nesta mesma pasta. O ZIP n�o cont�m o banco `hair-rafa.sqlite`, que guarda os dados locais.

Em **Galeria**, selecione a foto e marque **Publicar na galeria** para exibi-la imediatamente. Em **Cortes**, edite as seis op��es iniciais, crie novas categorias pelo campo Categoria ou exclua cards. Voc� pode subir uma foto no pr�prio card ou escolher uma foto da galeria. A primeira foto publicada na galeria substitui a imagem ilustrativa da capa.

Na aba Agenda, use as setas para mudar de m�s e toque em um dia para ver os compromissos. Os pontos indicam dias com reservas ou bloqueios. Abra Bloquear um hor�rio para registrar indisponibilidade.

`npm run build` produz o Worker. A hospedagem usa a vincula��o D1 DB e a migra��o em drizzle/. Configure ADMIN_PASSWORD e SESSION_SECRET com valores fortes no ambiente hospedado. ADMIN_USER � opcional e tem valor padr�o admin.

Para ativar o carrossel, configure INSTAGRAM_ACCESS_TOKEN no ambiente do servidor com um token autorizado pelo perfil profissional @hairrafa via Instagram Login e permiss�o instagram_business_basic. Reinicie o servidor. O feed exibe at� 12 fotos e atualiza o cache a cada 10 minutos quando h� visitas. Sem acesso, o site mostra um link para o perfil.

No painel, abra Cortes, escolha o corte e edite Dura��o do corte (minutos). Reservas j� confirmadas conservam a dura��o original.
