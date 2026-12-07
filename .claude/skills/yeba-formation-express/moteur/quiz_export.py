"""Export d'un quiz de fin de formation vers YEBA Center (Pilotage) et vers Airtable.

Format d'une question (source unique, dans le contenu de la formation) :
    dict(libelle=..., options=[A, B, C, D], bonne=0..3, explication=..., objectif="O1", duree=45)

- YEBA Center : POST /api/pilotage/formations/{id}/questionnaires  corps {"type": "quiz", "questions": [...]}
  (notes calculées sans IA : comparaison à la bonne réponse — IA Act, annexe III point 3 : aucune IA ne note).
- Airtable : deux textes « Questions » / « Réponses » prêts à coller dans les champs longs de la fiche.
L'envoi réel (API Pilotage, Airtable) n'est fait qu'après le « oui » d'Aurélien, par l'agent principal.
"""
import csv
import json
from pathlib import Path


def verifier(questions):
    assert 8 <= len(questions) <= 12, "un quiz de fin compte environ 10 questions"
    for i, q in enumerate(questions, 1):
        assert len(q["options"]) == 4, f"Q{i} : 4 options attendues"
        assert 0 <= q["bonne"] < 4, f"Q{i} : index de bonne réponse invalide"
        assert len(set(q["options"])) == 4, f"Q{i} : options en double"
    # répartition des bonnes réponses : éviter un motif devinable
    pos = [q["bonne"] for q in questions]
    assert max(pos.count(k) for k in range(4)) <= len(questions) // 2, "bonnes réponses trop souvent à la même place"
    return True


def exporter(questions, dossier, nom, titre_formation):
    verifier(questions)
    d = Path(dossier)
    d.mkdir(parents=True, exist_ok=True)
    corps = {"type": "quiz", "titre": f"Quiz de fin — {titre_formation}",
             "questions": [dict(libelle=q["libelle"], options=q["options"], bonne=q["bonne"],
                                explication=q["explication"], objectif=q.get("objectif", ""), duree=q.get("duree", 45))
                           for q in questions]}
    (d / f"{nom}_YEBA-Center.json").write_text(json.dumps(corps, ensure_ascii=False, indent=2), encoding="utf-8")
    with open(d / f"{nom}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(["N°", "Question", "A", "B", "C", "D", "Bonne réponse", "Explication", "Objectif"])
        for i, q in enumerate(questions, 1):
            w.writerow([i, q["libelle"], *q["options"], "ABCD"[q["bonne"]], q["explication"], q.get("objectif", "")])
    questions_txt = "\n".join(f"{i}. {q['libelle']}\n" + "\n".join(f"   {'ABCD'[k]}) {o}" for k, o in enumerate(q["options"]))
                              for i, q in enumerate(questions, 1))
    reponses_txt = "\n".join(f"{i}. {'ABCD'[q['bonne']]} — {q['explication']}" for i, q in enumerate(questions, 1))
    (d / f"{nom}_Airtable.txt").write_text("QUESTIONS\n" + questions_txt + "\n\nRÉPONSES\n" + reponses_txt, encoding="utf-8")
    return questions_txt, reponses_txt
