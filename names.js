// Bot isimleri: 175 ülkeden yaygın adlar. Botlar "B_" ön ekiyle görünür, yanında ülke bayrağı.
const LIST = `TR:Emre,Ayşe,Burak,Zeynep|US:Mike,Emily,Jake|GB:Oliver,Amelia,Harry|DE:Lukas,Lena,Jonas|FR:Louis,Chloé,Hugo|IT:Marco,Giulia,Luca|ES:Javier,Lucía,Pablo|PT:João,Inês,Tiago|NL:Daan,Sanne,Bram|BE:Arthur,Louise|CH:Noah,Lea|AT:Felix,Anna|IE:Seán,Aoife|SE:Erik,Elsa|NO:Henrik,Ingrid|DK:Mads,Freja|FI:Eero,Aino|IS:Gunnar,Sigrún|PL:Jakub,Zofia|CZ:Tomáš,Tereza|SK:Marek,Zuzana|HU:Bence,Réka|RO:Andrei,Ioana|BG:Georgi,Maria|GR:Nikos,Eleni|CY:Andreas,Christina|MT:Matthew,Gabriela|SI:Luka,Nika|HR:Ivan,Petra|BA:Amar,Lejla|RS:Stefan,Milica|ME:Marko,Jovana|MK:Bojan,Ana|AL:Arben,Elira|XK:Arlind,Blerta|UA:Oleksandr,Olena|BY:Artyom,Darya|MD:Ion,Cristina|LT:Matas,Gabija|LV:Jānis,Laura|EE:Rasmus,Mia|RU:Dmitri,Anastasia|GE:Giorgi,Nino|AM:Aram,Ani|AZ:Murad,Leyla|KZ:Nursultan,Aruzhan|UZ:Timur,Madina|TM:Serdar,Aýna|KG:Bakyt,Aigerim|TJ:Firdavs,Zarina|MN:Bat,Saraa|CN:Wei,Mei,Jun|JP:Kenji,Yuki,Haruto|KR:Minjun,Jiwoo|TW:Chen,Yi-ting|HK:Ka-ho,Wing|MO:Hou,Ieng|IN:Arjun,Priya,Rohan|PK:Ali,Ayesha|BD:Rahim,Nusrat|LK:Kasun,Dilani|NP:Sagar,Sita|BT:Karma,Pema|MV:Ibrahim,Aishath|AF:Ahmad,Farida|IR:Reza,Sara|IQ:Mustafa,Zahra|SY:Omar,Lina|LB:Karim,Nour|JO:Yazan,Rania|IL:Noam,Tamar|PS:Yousef,Dana|SA:Faisal,Noura|AE:Hamdan,Mariam|QA:Tamim,Hessa|KW:Fahad,Dana|BH:Salman,Fatima|OM:Said,Muna|YE:Saleh,Huda|EG:Ahmed,Nour|LY:Khaled,Amal|TN:Yassine,Ines|DZ:Amine,Yasmine|MA:Youssef,Salma|MR:Mohamed,Mariem|SD:Osman,Amna|SS:Deng,Nyandeng|ET:Abebe,Hana|ER:Tesfay,Senait|DJ:Hassan,Amina|SO:Abdi,Hodan|KE:Brian,Wanjiru|UG:Moses,Grace|TZ:Baraka,Neema|RW:Jean,Aline|BI:Eric,Claudine|NG:Chinedu,Ngozi,Tunde|GH:Kwame,Ama|CI:Yao,Aya|SN:Moussa,Awa|ML:Bakary,Fatoumata|BF:Issa,Salimata|NE:Abdou,Hadiza|TD:Mahamat,Achta|CM:Samuel,Brenda|GA:Paul,Nadège|CG:Prince,Grâce|CD:Patrick,Merveille|AO:João,Esperança|ZM:Mwila,Chanda|ZW:Tendai,Rutendo|MW:Chikondi,Thandiwe|MZ:Tomás,Celeste|ZA:Sipho,Thandi,Pieter|NA:Tjiuai,Ndapewa|BW:Kabelo,Naledi|LS:Thabo,Lineo|SZ:Sibusiso,Nomsa|MG:Rado,Fara|MU:Kevin,Anjali|SC:Ryan,Natasha|KM:Said,Fatima|CV:Nelson,Djamila|GM:Lamin,Isatou|GN:Mamadou,Mariama|SL:Ibrahim,Fatmata|LR:Joseph,Hawa|TG:Komla,Akossiwa|BJ:Koffi,Rachida|GQ:Pedro,Rosa|ST:Leonel,Neusa|GW:Braima,Aissatu|CF:Thierry,Aurélie|CA:Liam,Charlotte|MX:Diego,Valeria,Santiago|GT:José,Sofía|BZ:Darren,Keisha|HN:Carlos,Daniela|SV:Óscar,Andrea|NI:Luis,María|CR:Esteban,Camila|PA:Ricardo,Ana|CU:Yoel,Yanelis|DO:Wilson,Yokasta|HT:Jean,Widline|JM:Andre,Shanice|TT:Kyle,Anisa|BS:Dwayne,Tamika|BB:Jamal,Kerry|CO:Andrés,Valentina|VE:Gabriel,Daniela|EC:Mateo,Camila|PE:Alonso,Ximena|BO:Rodrigo,Paola|CL:Benjamín,Isidora|AR:Matías,Martina,Tomás|UY:Facundo,Agustina|PY:Rodrigo,Luana|BR:Lucas,Ana,Gabriel|GY:Ravi,Shania|SR:Ryan,Priya|AU:Jack,Charlotte|NZ:Nikau,Aroha|FJ:Josefa,Mere|PG:Kila,Rose|WS:Tavita,Sina|TO:Sione,Mele|VU:Kalo,Leiwia|SB:Mikael,Joy|PH:Juan,Angel|ID:Budi,Siti,Rizky|MY:Amir,Nurul|SG:Darren,Hui Min|TH:Somchai,Ploy|VN:Minh,Linh|KH:Sokha,Srey|LA:Khamla,Noy|MM:Aung,Thandar|BN:Hakim,Nur|TL:Mário,Ana|LU:Gabriel,Emma|LI:Fabian,Laura|MC:Louis,Charlotte|AD:Marc,Laia|SM:Matteo,Sofia|PR:Javier,Adriana`;

export const BOT_NAMES = LIST.split('|').flatMap(e => { const [cc, names] = e.split(':'); return names.split(',').map(n => ({ cc, name: n })); });
export const COUNTRY_COUNT = new Set(LIST.split('|').map(e => e.split(':')[0])).size;
export const flag = cc => String.fromCodePoint(...[...cc.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));

export function pickBots(n, playerCc = 'TR') {
  const pool = [...BOT_NAMES].sort(() => Math.random() - .5), out = [], used = new Set();
  for (const b of pool) { if (out.length >= n) break; if (used.has(b.cc)) continue; used.add(b.cc); out.push({ name: 'B_' + b.name, cc: b.cc }); }
  return out;
}

// ---------------- takma ad filtresi (istemci ve sunucu aynısını kullanır) ----------------
// Mağaza kuralı: oyunculara görünen adlarda küfür/hakaret engellenmeli. Leet yazımı (s1k, 0r0spu) da yakalanır.
const BAD_LONG = ['orospu', 'yarrak', 'amcik', 'amcık', 'gotveren', 'götveren', 'pezevenk', 'kahpe', 'siktir', 'sikis', 'sikiş', 'sikerim', 'yavsak', 'yavşak', 'ibne', 'gavat', 'kaltak', 'surtuk', 'sürtük', 'serefsiz', 'şerefsiz', 'anani', 'ananı', 'bacini', 'bacını', 'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'dick', 'pussy', 'asshole', 'bastard', 'rapist', 'hitler', 'nazi', 'porn', 'admin', 'moderator', 'azaleasan', 'claude', 'anthropic'];
const BAD_SHORT = ['amk', 'aq', 'oç', 'oc', 'sik', 'piç', 'pic', 'got', 'göt', 'mk', 'sex', 'fck', 'kkk'];
const norm = s => s.toLocaleLowerCase('tr').replace(/[0@4]/g, m => ({ '0': 'o', '@': 'a', '4': 'a' })[m]).replace(/1/g, 'i').replace(/3/g, 'e').replace(/5/g, 's').replace(/7/g, 't').replace(/(.)\1+/g, '$1');
export function nickProblem(v) {
  if (!/^[\p{L}\d_]{3,16}$/u.test(v)) return 'format';
  const n = norm(v), plain = n.replace(/_/g, '');
  if (BAD_LONG.some(b => plain.includes(norm(b)))) return 'bad';
  const parts = n.split(/[_\d]+/).filter(Boolean);
  if (parts.some(p => BAD_SHORT.includes(p)) || BAD_SHORT.some(b => plain === norm(b) || plain.startsWith(norm(b) + 'x'))) return 'bad';
  if (/^b_/i.test(v)) return 'bad'; // botlara ayrılmış ön ek
  return null;
}
