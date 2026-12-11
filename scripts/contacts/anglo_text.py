"""Small text helpers the Anglo-register adapters share."""
import re

SMALL = {"of", "and", "the", "for", "in", "at", "on", "to", "de", "la", "y", "du", "des", "le", "les", "et", "sur", "aux", "en"}
KEEP_UPPER = re.compile(r"^(PO|P\.O\.|NE|NW|SE|SW|US|II|III|IV|HQ|MLK|USA|ISD|CCRD|JFK|FM|RR|HC|SR|CR|LLC|YMCA|VFW)$")


def smart_title(text):
    """The survey writes names and streets in capitals; this is the same name the way it is read. Initials and directions keep their capitals."""
    words = []
    for i, w in enumerate(" ".join(str(text or "").replace("`", "'").split()).split(" ")):
        if not w:
            continue
        if KEEP_UPPER.match(w):
            words.append(w)
        elif i and w.lower() in SMALL:
            words.append(w.lower())
        elif any(c.isdigit() for c in w):
            words.append(re.sub(r"(?<=\d)[A-Z]{2}\b", lambda m: m.group(0).lower(), w))
        else:
            parts = re.split(r"([-/'’])", w.lower())
            out = []
            for j, p in enumerate(parts):
                if p in ("-", "/", "'", "’") or not p:
                    out.append(p)
                elif j >= 2 and parts[j - 1] in ("'", "’") and len(parts[j - 2]) > 1 and p == "s":
                    out.append(p)                      # JOHN'S -> John's
                else:
                    out.append(p[0].upper() + p[1:])
            words.append("".join(out))
    return " ".join(words)


# core.make_row() keeps a mailbox whose name is one word (sarahl@, gharkin@) because it cannot tell a desk from a person. These registers are
# written by the institutions' own staff, so a lone surname or first name does turn up; an Anglo adapter therefore keeps only a mailbox whose
# name says it is a desk (library@, archives@, info@, enquiries@, museum@), and the rest costs a contact rather than naming somebody.
DESK = ("libr", "archiv", "arkiv", "info", "admin", "museum", "heritage", "enquir", "inquir", "office", "contact", "reception", "service", "local",
        "records", "genealog", "history", "reading", "studies", "visitor", "welcome", "tourism", "reference", "research", "collection", "council",
        "customer", "general", "mail", "post", "hello", "bookings", "booking", "community")


def desk_emails(values):
    out = []
    for v in values:
        for a in str(v or "").replace("mailto:", "").replace(";", " ").replace(",", " ").split():
            local = a.split("@")[0].lower()
            if "@" in a and any(s in local for s in DESK) and a not in out:
                out.append(a)
    return out
