import type { Locale, ReportReason } from '@myzum/shared';

export interface PlacesStrings {
  locale: Locale;
  otherLanguage: string;
  explore: {
    title: string;
    text: string;
    mine: string;
    all: string;
    none: string;
    noMore: string;
    failed: string;
    save: string;
    saved: string;
  };
  /** Cada parte: su título y lo que dice. */
  privacy: {
    title: string;
    text: string;
    /** Va seguido de su usuario de GitHub. */ who: string;
    parts: readonly (readonly [string, ...string[]])[];
  };
  report: {
    title: string;
    text: string;
    reasons: Record<ReportReason, string>;
    thanks: string;
    failed: string;
    close: string;
  };
  admin: {
    title: string;
    text: string;
    none: string;
    closed: string;
    block: string;
    restore: string;
    blocked: string;
    failed: string;
    find: string;
    look: string;
    notFound: string;
  };
}

export const PLACES: Record<Locale, PlacesStrings> = {
  es: {
    locale: 'es',
    otherLanguage: 'English',
    explore: {
      title: 'Explorar ciudades',
      text: 'Ciudades de otras personas que han querido salir aquí.',
      mine: 'Tus favoritas',
      all: 'Las últimas',
      none: 'Todavía no hay ninguna.',
      noMore: 'No hay más por ahora.',
      failed: 'No se han podido cargar. Recarga la página.',
      save: 'Guardar',
      saved: 'Guardada',
    },
    privacy: {
      title: 'Privacidad',
      text: 'Qué guarda Myzum, para qué y cómo se borra.',
      who: 'Esta web la lleva, y responde de tus datos, esta persona en GitHub: ',
      parts: [
        [
          'Si solo visitas',
          'No guardamos tu dirección IP, tu ubicación ni qué navegador usas. No hay analítica ni publicidad.',
          'Tu dirección IP se usa un momento para frenar a quien pide demasiado, resumida y mezclada con un dato que cambia cada día.',
          'El idioma, la vista, tus favoritas y, mientras dure la pestaña, el código que te hayan dado se quedan en tu navegador.',
          'Si denuncias una página se apunta el motivo y el día, no quién eres.',
        ],
        [
          'Si tienes una ciudad',
          'De GitHub guardamos tu número y tu nombre de usuario. Ni tu correo ni tu contraseña.',
          'Lo que escribes en tu ciudad y tu CV son públicos: los ve cualquiera que abra tu dirección.',
          'Al entrar leemos de GitHub lo que tus repositorios públicos ya enseñan: nombre, descripción, lenguajes y web. Esa copia solo la ves tú, y al día deja de usarse.',
          'Lo que editas y no has guardado se queda en tu navegador, una semana como mucho. Se borra al guardar o al salir.',
          'Si conectas repositorios guardamos su nombre, su descripción, sus lenguajes y su web, que solo ves tú, y si algo ha ido bien o mal. Nunca tu código.',
          'De lo que pasa en ellos se guardan los últimos 30 avisos de cada edificio y los 40 últimos trabajos de sus workflows, un mes como mucho, y solo los detalles que actives. Los ve quien tenga un código tuyo; los trabajos, solo si el código es con detalle.',
          'Si conectas tu equipo de agentes de IA se guarda lo último que ha dicho cada uno (qué clase de tarea hace, cómo le va y, si lo activas, su título), diez minutos. Nunca lo que le pides ni tu código. Lo ve quien tenga un código tuyo con detalle.',
          'De los códigos que creas se guarda el nombre que les pones, no el código: en su lugar, un resumen que no sirve para entrar.',
          'Una cookie recuerda que has entrado, una semana. Mientras entras hay otra, de diez minutos. No hay ninguna más.',
        ],
        [
          'Dónde está y cómo se borra',
          'En Cloudflare, que es quien aloja esta web.',
          'En Copia, dentro del editor, puedes llevarte tus datos o borrar la cuenta. Deja de verse en un minuto como mucho y no se puede deshacer. Las copias de seguridad de Cloudflare pueden tardar 30 días más en caducar.',
          'Tu dirección se guarda 90 días para que nadie más la coja, con un resumen que solo sirve para devolvértela.',
          'Si retiramos tu página por una denuncia y borras la cuenta, tu número de GitHub y esa dirección se guardan un año para que no se vuelva a publicar lo mismo.',
          'Si ya no puedes entrar, escribe a quien lleva esta web.',
          'Al quitar un repositorio, o la App en GitHub, se borra lo que hubiera de él.',
        ],
      ],
    },
    report: {
      title: 'Denunciar esta página',
      text: '¿Qué le pasa? Lo revisará quien lleva esta web. No se guarda quién denuncia.',
      reasons: {
        impersonation: 'Se hace pasar por otra persona o empresa',
        personal: 'Enseña datos personales de alguien',
        offensive: 'Es ofensiva o acosa a alguien',
        illegal: 'Es ilegal o peligrosa',
        spam: 'Es publicidad o un engaño',
      },
      thanks: 'Apuntado. Gracias por avisar.',
      failed: 'No se ha podido enviar. Prueba dentro de un minuto.',
      close: 'Cerrar',
    },
    admin: {
      title: 'Moderar',
      text: 'Páginas denunciadas o retiradas. Una retirada deja de verse, en un minuto como mucho; su dueño la conserva y puede borrarla.',
      none: 'No hay nada que revisar.',
      closed: 'Aquí no hay nada para esta cuenta.',
      block: 'Retirar',
      restore: 'Devolver',
      blocked: 'Retirada',
      failed: 'No se ha podido, o la página ha cambiado. Recarga y vuelve a mirarla.',
      find: 'Buscar una página por su dirección',
      look: 'Buscar',
      notFound: 'No hay ninguna página en esa dirección.',
    },
  },
  en: {
    locale: 'en',
    otherLanguage: 'Español',
    explore: {
      title: 'Explore cities',
      text: 'Cities from other people who chose to be listed here.',
      mine: 'Your favourites',
      all: 'Latest',
      none: 'There are none yet.',
      noMore: 'No more for now.',
      failed: 'They could not be loaded. Reload the page.',
      save: 'Save',
      saved: 'Saved',
    },
    privacy: {
      title: 'Privacy',
      text: 'What Myzum keeps, why, and how to delete it.',
      who: 'This site is run by, and your data is the responsibility of, this person on GitHub: ',
      parts: [
        [
          'If you just visit',
          'We do not keep your IP address, your location or which browser you use. There are no analytics or ads.',
          'Your IP address is used for a moment to slow down anyone asking for too much, hashed and mixed with something that changes every day.',
          'Your language, view, favourites and, for as long as the tab lasts, any code you were given stay in your browser.',
          'If you report a page we note the reason and the day, not who you are.',
        ],
        [
          'If you have a city',
          'From GitHub we keep your number and your user name. Neither your email nor your password.',
          'What you write in your city and your CV are public: anyone who opens your address can see them.',
          'When you sign in we read from GitHub what your public repositories already show: name, description, languages and website. Only you see that copy, and it is not used after a day.',
          'What you edit and have not saved stays in your browser, for a week at most. It goes when you save or sign out.',
          'If you connect repositories we keep their name, description, languages and website, which only you see, and whether something went well or badly. Never your code.',
          'Of what happens in them we keep the last 30 notices for each building and the last 40 jobs of its workflows, for a month at most, and only the details you turn on. People who have a code from you can see them; the jobs, only with a detailed code.',
          'If you connect your team of AI agents we keep the last thing each one said (what kind of task it is on, how it is going and, if you turn it on, its title), for ten minutes. Never what you ask it or your code. People who have a detailed code from you can see it.',
          'Of the codes you create we keep the name you give them, not the code: in its place, a digest that is no use for getting in.',
          'One cookie remembers that you signed in, for a week. While you sign in there is another, for ten minutes. There are no others.',
        ],
        [
          'Where it is and how to delete it',
          'At Cloudflare, which hosts this site.',
          'Under Backup, in the editor, you can take your data with you or delete your account. It stops being visible within a minute and it cannot be undone. Cloudflare’s backups may take 30 more days to expire.',
          'Your address is held for 90 days so that nobody else takes it, with a digest that is only used to give it back to you.',
          'If we remove your page after a report and you delete your account, your GitHub number and that address are kept for a year so that the same thing is not published again.',
          'If you can no longer sign in, write to whoever runs this site.',
          'When you remove a repository, or the App on GitHub, whatever we had about it is deleted.',
        ],
      ],
    },
    report: {
      title: 'Report this page',
      text: 'What is wrong with it? Whoever runs this site will look into it. We do not keep who reports.',
      reasons: {
        impersonation: 'It pretends to be another person or company',
        personal: 'It shows someone’s personal data',
        offensive: 'It is offensive or harasses someone',
        illegal: 'It is illegal or dangerous',
        spam: 'It is advertising or a scam',
      },
      thanks: 'Noted. Thank you for telling us.',
      failed: 'It could not be sent. Try again in a minute.',
      close: 'Close',
    },
    admin: {
      title: 'Moderate',
      text: 'Reported or removed pages. A removed one stops being visible within a minute; its owner keeps it and can delete it.',
      none: 'There is nothing to review.',
      closed: 'There is nothing here for this account.',
      block: 'Remove',
      restore: 'Restore',
      blocked: 'Removed',
      failed: 'That did not work, or the page has changed. Reload and look at it again.',
      find: 'Find a page by its address',
      look: 'Find',
      notFound: 'There is no page at that address.',
    },
  },
};
