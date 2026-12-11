# es-dir3: mailboxes on hosts that are not a council's own (11 Dec 2026)

**Method.** Of the 2,955 mail hosts in `data/contacts/es-dir3/ES.json.gz` (5,682 rows before this review), 2,750 appear for exactly one
municipality. 114 of those are neither the municipality's own domain (the host's first label shares letters with the town's name) nor a
`.cat` / `.eus` / `.gal` host nor an official pattern (`ayto`, `ajuntament`, `concello`, `udal`, `dip*`, `gob`, `gva`, `jcyl`, ...). Those 114
were judged **by the host's name alone** (no website was opened). Hosts shared by two to six municipalities were also looked at (64 hosts)
for the same plain-commercial names; that is how the three legal publishers below were found.

**The rule applied.** An internet provider, a regional IT service, a provincial council's host, a savings bank that ran a mail programme for
small councils (`cajarural.com`, 17 towns, mailboxes like `aytofunes.3008@`) or a local web portal is a normal home for a small council's
mailbox and is KEPT. A host is dropped only where it is plainly a company that is not a mail host for councils (insurer, legal publisher) or a
look-alike of a free-mail domain that no council is known to use (the mail would go to a stranger). The list is `COMMERCIAL_HOSTS` in
`scripts/contacts/harvest_es_dir3.py` (one place; applied on each run and by `--filter-stored`).

**Result.** 11 mailboxes on 8 hosts dropped; each was the only mailbox of its row, so 11 rows left: 5,682 -> 5,671 rows.

## Dropped (8 hosts, 11 mailboxes, 11 rows)

| Host | Mailboxes | Town(s) | Why, from the host name |
|---|---|---|---|
| pelayo.com | info@ | El Payo | Pelayo is an insurance company (the known defect: the town's name read as a company) |
| laley-actualidad.es | afuentese@ | La Fuente de San Esteban | legal publisher (La Ley) |
| laley.net | atorrejon@, ariotuerto@ | Torrejon de Ardoz, Riotuerto | legal publisher (La Ley); two unrelated councils on one company |
| aranzadi.es | aytomat@ (twice) | Centenera de Andaluz, Matamala de Almazan | legal publisher; the same mailbox given for two towns |
| elconsultor.es | aurunuela@, aytosoto@ | Urunuela, Soto del Barco | publisher of council manuals |
| gemail.com | solanadelpino@ | Solana del Pino | look-alike of gmail.com |
| qmail.com | aytocortegana@ | Cortegana | look-alike of gmail.com |
| outlokk.com | aytocerecinoscarr@ | Cerecinos del Carrizal | look-alike of outlook.com |

Uncertain: laley.net and elconsultor.es also ran mail services for councils, so some of those four mailboxes may have worked once. They are
dropped because a publisher's host is not the council's and the DIR3 entry cannot be told from a registration made through the publisher.

## The 40 most suspicious single-municipality hosts that were KEPT, and why

(`name@host` is the mailbox's host; judged by name only.)

| Host | Town | Judgement |
|---|---|---|
| can.es | Monreal/Elo | Caja de Ahorros de Navarra (a savings bank); same mail programme as cajarural.com. Kept, doubtful |
| asturvia.cajastur.es | Ibias | Cajastur's internet-access service (a bank); kept, doubtful |
| intecosl.es | San Carlos del Valle | small IT company; local-part names the town; kept |
| euromatsl.com | Gargallo | small IT company; local-part names the town; kept |
| grupo7.com | Foradada del Toscar | small company; local-part names the town; kept |
| micro-area.com | Ruiloba | small IT company; kept |
| jrfcomputer.com | Cuadros | local computer shop; kept |
| blauinf.com | Gualta | local IT company; kept |
| dtinformatica.info | Morasverdes | local IT company; kept |
| masbytes.es | Monteagudo | local IT company; kept |
| formatica.es | Valencia de Alcantara | local IT company; kept |
| fonocom.es | Porzuna | telecom provider; kept |
| eurociber.es | Agudo | local provider; kept |
| euroter.es | Alacon | local provider; kept |
| helcom.plus | Penausende | local provider; kept |
| cib.es / cim.es / csa.es | Aldea del Rey / Villanueva de San Carlos / Sotillo de la Ribera | short names, unknown company; kept (cannot be judged from the name) |
| org.com | Naut Aran | generic; kept (unjudgeable) |
| foros.com | Penamellera Alta | generic; kept (unjudgeable) |
| gk.net | Urduliz | provider; kept |
| aixa.com | Benidoleig | unknown; kept |
| infocrack.net | Biure | provider/host; kept |
| infoservei.es | Sant Pau de Segúries | Catalan council IT service; kept |
| offcampus.net | Ullà | host; kept |
| liebre.com | Navaluenga | provider; kept |
| manchanet.es | Arenas de San Juan | La Mancha provider; kept |
| futunet.es | Iniesta | provider; kept |
| inicio.es | Navales | provider; kept |
| iespana.es | Tébar | portal host; kept |
| eresmas.es | San Juan del Monte | portal (ISP); kept |
| telepolis.com | Balones | ISP; kept |
| worldonline.es | Valle de Villaverde | ISP; kept |
| vnet.es | Benahavis | ISP; kept |
| telefonica.es | Cabezamesada | the telecom's own mail; kept |
| mundivia.es | San Vicente de la Barquera | ISP; kept |
| arrakis.net | Ses Salines | ISP; kept |
| btlink.net | Rodeiro | ISP; kept |
| netcom.es | Penamellera Baja | ISP; kept |
| issnet.net | Cantalpino | ISP; kept |
| jazfree.com / yazzfree.com | Villar de la Encina / San Pedro de Ceque | free-mail portal; kept |
| yahoo.com / outlook.com | Sorihuela / Navalosa | free mail; kept (the shared rules decided, the local-part names the town) |

**Not commercial but also odd (kept, flagged):** `diipusevilla.es`, `diplusevilla.es` (Pedrera, Villamanrique de la Condesa) look like
misspellings of `dipusevilla.es`; `dips-badajoz.es`, `dis-badajoz.es` (Monterrubio de la Serena, Valencia del Ventoso) look like misspellings
of `dip-badajoz.es`. They are not companies by name, so they were not dropped here; the mail may not arrive.

## The other 74 candidates (not listed one by one)

Town-name domains in another spelling or language (abadiano.org, oinati.net, mequinensa.com, riveira.com, najera.net, noain.es, alacantara.es,
aytosabi.es, aytobunyol.com, penatrevinca.com, ...); provincial council or regional-government hosts (dicoruna.es, dipburgos.es, dipgr.es,
dipsoria.com, dipuhuelva.es, diputacionalicante.es, dipu-sevilla.es, castillalamancha.es, local.cmm.es, gcanaria.com, aranweb.com);
Navarra's municipal IT company (animsa.com, aninsa.es, eprisa.es, esprinsa.es); regional employment portal (empleaextremadura.com);
regional and sub-domain hosts of the `ddl.net` family; provider-style hosts (arribes.net, euskalnet.net, ibercom.com, iberpyme.net,
correovia.com, navgalia.com, manchanet.es ...). None is a plain company by name.

## Known limit

DIR3 mailboxes may be stale: on 13 council websites compared by the harvest agent, 8 showed the same mailbox. This review does not fix that.
