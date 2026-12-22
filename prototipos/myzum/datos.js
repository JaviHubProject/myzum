// Datos FICTICIOS del prototipo (CLAUDE.md: los proyectos del autor nunca van en el repo). La actividad es inventada; en Myzum esto llegará del snapshot de cada proyecto.
export const KINDS = {
  front:{c:'#86a3e0',role:'Interfaz'}, movil:{c:'#83c3dd',role:'App móvil'}, back:{c:'#71b8a6',role:'Backend'},
  db:{c:'#aa95d6',role:'Datos'}, auth:{c:'#dcb863',role:'Identidad y secretos'}, ci:{c:'#e0946b',role:'CI/CD'},
  sec:{c:'#d4717a',role:'Seguridad'}, casa:{c:'#cfae88',role:'Domótica'}, red:{c:'#8d9fb8',role:'Red'}, ia:{c:'#e3a07c',role:'Claude Code'},
};
// rooms: [tipo, nombre, personaje, agente]. El orden es por filas; CI/CD va siempre en la última.
export const PROJECTS = [
  {id:'myzum',tower:'aguja',tags:['Workers','Three.js','D1'],name:'Myzum',sky:'#3b1a66',on:'#fff',acc:'#ffd24a',carpet:'#8a5bd1',cols:3,
   sum:'Este portfolio: cada proyecto es una oficina que reacciona a lo que pasa en su repositorio.',ver:'0.3',
   rooms:[['front','Lobby y oficinas','female-b','Lía'],['back','Worker','male-b','Teo'],['db','D1 y PageDO','female-e','Dana'],
          ['ia','Simulador','male-g','Nico'],['ci','CI/CD','robot','Cira'],['sec','Seguridad','male-c','Vigo']],
   work:['zoom continuo','proyección por modo','caché de la página pública','preset de oficina']},
  {id:'correo',tower:'proa',tags:['Docker','OAuth','MIT'],name:'Buzón',sky:'#b3452a',on:'#fff',acc:'#ffd9a8',carpet:'#d9633f',cols:3,
   sum:'Gestor de correo open source que cada persona instala en su propio equipo.',ver:'1.4',
   rooms:[['front','Bandeja de entrada','female-a','Noa'],['back','Sincronización','male-e','Bruno'],['db','Buzones','female-d','Irene'],
          ['auth','OAuth y secretos','male-a','Óscar'],['ci','CI/CD','robot','Bit'],['sec','Seguridad','male-c','Rubén']],
   work:['adjuntos grandes','reglas de etiquetado','reintentos de IMAP','búsqueda por remitente']},
  {id:'liga',tower:'pina',tags:['Móvil','API'],name:'Liga',sky:'#f2b632',on:'#2b1a00',acc:'#ffe27a',carpet:'#e59a1c',cols:2,
   sum:'App móvil de ejemplo para organizar una liga entre amigos.',ver:'0.9',
   rooms:[['movil','App móvil','female-c','Vera'],['back','API','male-d','Saúl'],['ci','CI/CD','worker','Leo'],['sec','Seguridad','male-c','Martín']],
   work:['pantalla de inicio','modo sin conexión','notificaciones','perfil']},
  {id:'recetas',tower:'terrazas',tags:['Web'],name:'Recetas',sky:'#24734f',on:'#fff',acc:'#c8f08a',carpet:'#3f9d6c',cols:2,
   sum:'App de ejemplo para guardar y planificar recetas.',ver:'2.1',
   rooms:[['front','Interfaz','male-f','Hugo'],['db','Datos','female-e','Clara'],['ci','CI/CD','robot','Pip'],['back','API','female-f','Alma']],
   work:['animaciones','gráfica semanal','importación de datos','caché']},
  {id:'trivial',tower:'vela',tags:['Web'],name:'Trivial',sky:'#8a1c3d',on:'#fff',acc:'#ffb3c4',carpet:'#c23a5e',cols:2,
   sum:'Juego de preguntas de ejemplo para varias personas.',ver:'0.6',
   rooms:[['front','Interfaz','female-b','Eva'],['back','API','male-g','Iván'],['ci','CI/CD','worker','Tom'],['sec','Seguridad','male-c','Gael']],
   work:['sala de espera','reconexión','marcador','ajustes']},
  {id:'servidor',tower:'nodo',tags:['Contenedores','VPN','IaC'],name:'Servidor',sky:'#1d49b4',on:'#fff',acc:'#9fd0ff',carpet:'#3a6fe0',cols:3,
   sum:'Servidor casero de ejemplo, con un contenedor por app y acceso remoto.',ver:'12',
   rooms:[['casa','Home Assistant','female-f','Sol'],['back','Contenedores','worker','Raúl'],['red','Red privada','male-e','Kike'],
          ['ia','Claude Code','male-a','Max'],['ci','Automatización','robot','Cron'],['db','Copias','female-d','Inés']],
   work:['plantilla de contenedor','copias nocturnas','reglas de red','panel de consumo']},
];
export const ACTIONS = [
  ['tiag','Encargar un hito al equipo','Modelo TIAG: tú eres el Director y apruebas dos veces'],
  ['push','Subir un cambio'],['pr','Pedir revisión'],['fail','Romper los tests'],['cve','Dependencia vulnerable'],['secret','Filtrar una clave'],['down','Tirar un servicio'],
];
export const STAGES = ['Lint','Tests','CodeQL','Build','Deploy'];
