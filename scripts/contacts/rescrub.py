#!/usr/bin/env python3
"""Offline: run every stored contact row through core.make_row() again and rewrite the files whose rows change.

core.make_row() refuses an address that reads as a person's (core.personal_mailbox, which reads the given-name catalogue as it stands today). A
catalogue that grows can flag an address that passed when the rows were harvested, and scripts/check-data.py then stops the build on every such row.
This puts the store back in step: the address is dropped; a row left with nothing to reach and no website or operator is dropped. Makes no request.

Run from the repository root: python3 scripts/contacts/rescrub.py [source ...]   (no source: all of them)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from contacts import core  # noqa: E402


def scrub(rows):
    """(rows kept, how many addresses were dropped, how many rows were dropped)"""
    kept, emails, dropped = [], 0, 0
    for r in rows:
        new = core.make_row(r)
        if new is None:
            dropped += 1
            continue
        emails += len(r.get("email", [])) - len(new.get("email", []))
        kept.append(new)
    return kept, emails, dropped


def main(only=()):
    total = [0, 0]
    for source, path in core.stored_files():
        if only and source not in only:
            continue
        doc = core.read_file(path)
        rows, emails, dropped = scrub(doc["rows"])
        if rows != doc["rows"]:
            cc = os.path.basename(path).split(".")[0]
            core.write_source(source, cc, rows, doc["harvested"])
            total[0] += emails
            total[1] += dropped
            print(f"{source}/{cc}: {emails} address(es) dropped, {dropped} row(s) left empty and dropped")
    print(f"total: {total[0]} addresses, {total[1]} rows")


if __name__ == "__main__":
    main(tuple(sys.argv[1:]))
