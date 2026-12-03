# Regole per lo schema logico relazionale

Come ER Studio traduce un diagramma ER in schema logico. Le regole seguono il metodo
spiegato a lezione (slide «La progettazione logica»), riscritto qui con parole nostre.
Le scelte che le slide lasciano aperte sono in fondo, in «Scelte di ER Studio».

## Come si scrive lo schema

```
NomeTabella(ChiavePrimaria, Attributo, …, ChiaveEsterna)
```

- **Chiave primaria**: attributi sottolineati.
- **Chiave esterna**: in corsivo.
- Sotto le tabelle, l'elenco dei **vincoli di integrità referenziale**, numerati:
  `V1(Tabella): Tabella.ChiaveEsterna = TabellaRiferita.Chiave`
- Partecipazione obbligatoria del lato che contiene la chiave esterna → la chiave esterna è
  **NOT NULL**. Partecipazione facoltativa → nessun vincolo in più.

## 1. Elementi a traduzione immediata

| Nel diagramma ER | Nello schema logico |
|---|---|
| Entità | Una tabella con lo stesso nome |
| Attributo semplice | Una colonna della tabella |
| Attributo chiave (pallino pieno) | Colonna della chiave primaria (sottolineata) |
| Associazione 1:N | Chiave esterna nella tabella dell'entità **dal lato N**, che punta alla chiave dell'entità dal lato 1. Gli attributi dell'associazione vanno nella stessa tabella, accanto alla chiave esterna |
| Associazione 1:1 | Chiave esterna in **una** delle due tabelle, con gli attributi dell'associazione. Scelta predefinita: nella tabella dell'entità con partecipazione obbligatoria (così la chiave esterna è NOT NULL); si può cambiare |
| Partecipazione obbligatoria (linea continua) | Chiave esterna NOT NULL |
| Partecipazione facoltativa (tratteggiata) | Niente |

Il «lato N» è l'entità con la N scritta sul suo collegamento: nel diagramma
AGENZIA —1— effettua —N— TRANSAZIONE la chiave esterna va in Transazione.

## 2. Elementi da ristrutturare prima di tradurre

ER Studio fa la ristrutturazione da solo, senza toccare il disegno, e poi applica le regole del punto 1.

**Associazione N:M**
Diventa una nuova tabella, con il nome dell'associazione, legata alle due entità da due associazioni 1:N.
Contiene le due chiavi esterne, che insieme formano la chiave primaria, più gli attributi dell'associazione.

**Attributo composto**
Si sostituisce con un attributo semplice per ogni sua parte (Indirizzo → Via, Civico, CAP…).
Il nome «Indirizzo» sparisce.

**Attributo multiplo (multivalore)**
Diventa una nuova tabella legata all'entità da una 1:N. Contiene il valore e la chiave esterna
verso l'entità; insieme formano la chiave primaria.

**Associazione di grado 3 (ternaria) o più**
Diventa una nuova tabella legata a ognuna delle entità da una 1:N. Contiene una chiave esterna per ogni
entità più gli attributi dell'associazione. Chiave primaria predefinita: tutte le chiavi esterne.

**Generalizzazione (IS-A)** — una di tre strade:
1. *Figlie nel padre*: resta solo la tabella del padre, che prende anche gli attributi delle figlie.
2. *Padre nelle figlie*: restano solo le tabelle delle figlie, ognuna con la chiave e gli attributi del padre.
   Ha senso solo con copertura totale.
3. *Associazioni 1:1*: restano tutte le tabelle; ogni figlia ha come chiave primaria la chiave del padre,
   che è anche chiave esterna verso il padre (NOT NULL).

## Cose non trattate dalle slide

- Associazioni ricorsive (un'entità con sé stessa).
- Carico applicativo (volumi, operazioni): può portare a cambiare il diagramma *prima* della traduzione; resta al progettista.
- Normalizzazione: si fa *dopo* la traduzione; ER Studio per ora non la controlla.
- Codice SQL: le slide non lo trattano.

## Scelte di ER Studio

1. **Nome delle chiavi esterne**: il nome dell'entità a cui puntano (es. `Transazione(…, Agenzia)`).
   Se in una tabella due chiavi esterne puntano alla stessa entità, o l'associazione è ricorsiva,
   si aggiunge il nome dell'associazione (es. `ComuneAbita`, `ComuneÈNato`).
   Ogni nome si può cambiare con un clic nello schema logico; il disegno non cambia.
2. **Generalizzazioni**: nessuna strada predefinita. Prima di tradurre, ER Studio chiede per ogni
   generalizzazione: figlie nel padre, padre nelle figlie, oppure associazioni 1:1.
3. **Associazioni 1:1**: la chiave esterna va dal lato con partecipazione obbligatoria
   (se ce n'è uno solo); si può spostare dall'altro lato.
4. **Chiave primaria delle tabelle nuove**: sottolineata subito.
5. **SQL**: istruzioni `CREATE TABLE` per MySQL o PostgreSQL, a scelta. I tipi dei campi
   sono proposti dal nome (data, numero, testo…) e si possono cambiare.
6. **Attributi sulle associazioni**: solo semplici, come nelle slide.
