"""Idempotent Indian outpatient clinical sample dataset matching CareLoop AI Stitch screens."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any


def seed_demo_data(repo: Any) -> None:
    """Populate realistic OPD patients, historical docs, context snapshots, SOAPs, and Rx."""
    if repo.list_episodes():
        return

    now = datetime.now(timezone.utc)

    doctor = repo.upsert_doctor(
        {
            "id": "doc-ananya-001",
            "full_name": "Dr. Ananya Sharma, MD",
            "specialty": "Internal Medicine & Diabetology",
            "clinic_name": "CareLoop Multispecialty OPD, Mumbai",
        }
    )
    repo.upsert_doctor(
        {
            "id": "doc-rajesh-002",
            "full_name": "Dr. Rajesh Kulkarni, DM",
            "specialty": "Cardiology & Preventive Care",
            "clinic_name": "CareLoop Heart & Vascular Clinic, Mumbai",
        }
    )
    repo.upsert_doctor(
        {
            "id": "doc-priya-003",
            "full_name": "Dr. Priya Nair, MS",
            "specialty": "General & Post-Op Surgery",
            "clinic_name": "CareLoop Surgical Recovery Center, Mumbai",
        }
    )

    patients_seed = [
        {
            "id": "pat-rohan-001",
            "full_name": "Rohan Deshmukh",
            "preferred_lang": "mr",
            "phone_or_email": "rohan.deshmukh@example.com",
            "chronic_profile": {
                "age_sex": "54M",
                "uhid": "CL-2026-0418",
                "visit_slot": "18 Dec • 10:30 AM",
                "visit_reason": "Urgent: High BP & Chest Heaviness",
                "room_group": "VISIT_ROOM",
                "wait_minutes": 28,
                "conditions": ["Type 2 Diabetes Mellitus (6 yrs)", "Essential Hypertension"],
                "medications": ["Telmisartan 40 mg OD", "Metformin 500 mg BD"],
                "allergies": ["Sulfa drugs (mild rash)"],
            },
        },
        {
            "id": "pat-meera-002",
            "full_name": "Meera Nair",
            "preferred_lang": "en",
            "phone_or_email": "meera.nair@example.com",
            "chronic_profile": {
                "age_sex": "61F",
                "uhid": "CL-2026-0392",
                "visit_slot": "18 Dec • 10:45 AM",
                "visit_reason": "Urgent: Post-Meal Hypoglycemia",
                "room_group": "VISIT_ROOM",
                "wait_minutes": 19,
                "conditions": ["Type 2 Diabetes on Glimepiride", "CKD Stage 2"],
                "medications": ["Glimepiride 1 mg OD", "Cilnidipine 10 mg OD"],
                "allergies": ["NKDA"],
            },
        },
        {
            "id": "pat-anita-003",
            "full_name": "Anita Devi",
            "preferred_lang": "hi",
            "phone_or_email": "anita.devi@example.com",
            "chronic_profile": {
                "age_sex": "48F",
                "uhid": "CL-2026-0401",
                "visit_slot": "17 Dec • 04:15 PM",
                "visit_reason": "Follow-up: Thyroid & Lipid Review",
                "room_group": "VISIT_ROOM",
                "wait_minutes": 12,
                "conditions": ["Hypothyroidism", "Dyslipidemia"],
                "medications": ["Thyroxine 50 mcg OD", "Rosuvastatin 10 mg HS"],
                "allergies": ["NKDA"],
            },
        },
        {
            "id": "pat-vikram-004",
            "full_name": "Vikram Singh",
            "preferred_lang": "hi",
            "phone_or_email": "vikram.singh@example.com",
            "chronic_profile": {
                "age_sex": "39M",
                "uhid": "CL-2026-0375",
                "visit_slot": "15 Dec • 11:00 AM",
                "visit_reason": "Post-Op Day 4: Wound & Fever Check",
                "room_group": "VISIT_ROOM",
                "wait_minutes": 9,
                "conditions": ["Post-Laparoscopic Appendectomy (Day 4)"],
                "medications": ["Cefuroxime 500 mg BD", "Paracetamol 650 mg SOS"],
                "allergies": ["Ibuprofen"],
            },
        },
        {
            "id": "pat-suresh-005",
            "full_name": "Suresh Patel",
            "preferred_lang": "hi",
            "phone_or_email": "suresh.patel@example.com",
            "chronic_profile": {
                "age_sex": "52M",
                "uhid": "CL-2026-0350",
                "visit_slot": "12 Dec • 09:30 AM",
                "visit_reason": "Medication Refill: Metformin & Statin",
                "room_group": "VERIFIED",
                "wait_minutes": 0,
                "conditions": ["Type 2 Diabetes Mellitus", "Coronary Artery Disease (Stable)"],
                "medications": ["Metformin SR 500 mg BD", "Atorvastatin 20 mg HS", "Aspirin 75 mg OD"],
                "allergies": ["NKDA"],
            },
        },
        {
            "id": "pat-priya-006",
            "full_name": "Priya Menon",
            "preferred_lang": "ta",
            "phone_or_email": "priya.menon@example.com",
            "chronic_profile": {
                "age_sex": "34F",
                "uhid": "CL-2026-0422",
                "visit_slot": "18 Dec • 11:15 AM",
                "visit_reason": "Follow-up: Iron Deficiency Anemia",
                "room_group": "AWAITING_ARRIVAL",
                "wait_minutes": 5,
                "conditions": ["Iron Deficiency Anemia"],
                "medications": ["Ferrous Ascorbate OD"],
                "allergies": ["NKDA"],
            },
        },
        {
            "id": "pat-arjun-007",
            "full_name": "Arjun Verma",
            "preferred_lang": "hi",
            "phone_or_email": "arjun.verma@example.com",
            "chronic_profile": {
                "age_sex": "45M",
                "uhid": "CL-2026-0429",
                "visit_slot": "18 Dec • 11:45 AM",
                "visit_reason": "Seasonal Allergic Rhinitis Check",
                "room_group": "AWAITING_ARRIVAL",
                "wait_minutes": 2,
                "conditions": ["Seasonal Allergic Rhinitis"],
                "medications": [],
                "allergies": ["NKDA"],
            },
        },
    ]

    for p in patients_seed:
        repo.upsert_patient(p)

    # Historical documents for Rohan Deshmukh (Stage 1 longitudinal context inputs)
    doc1 = repo.add_medical_document(
        {
            "id": "mdoc-rohan-hba1c",
            "patient_id": "pat-rohan-001",
            "doc_type": "LAB_REPORT_PDF",
            "storage_url": "gs://geminisprint26del-4619-careloop-docs-8f4a2c/seed/Thyrocare_HbA1c_Dec2026.pdf",
            "extracted_metadata": {
                "filename": "Thyrocare_HbA1c_Dec2026.pdf",
                "subtitle": "Lab PDF • HbA1c 8.6%",
                "biomarkers": [
                    {
                        "name": "Blood Pressure (Clinic)",
                        "observed": "164/98 mmHg",
                        "reference": "< 120/80 mmHg",
                        "date": "18 Dec",
                        "source": "Clinic Triage",
                        "flag": "Critical",
                    },
                    {
                        "name": "HbA1c",
                        "observed": "8.6%",
                        "reference": "< 5.7%",
                        "date": "16 Dec",
                        "source": "Thyrocare PDF",
                        "flag": "High",
                    },
                    {
                        "name": "Fasting Blood Glucose",
                        "observed": "178 mg/dL",
                        "reference": "70-99 mg/dL",
                        "date": "16 Dec",
                        "source": "Thyrocare PDF",
                        "flag": "High",
                    },
                ],
            },
        }
    )
    doc2 = repo.add_medical_document(
        {
            "id": "mdoc-rohan-oldrx",
            "patient_id": "pat-rohan-001",
            "doc_type": "PAST_PRESCRIPTION",
            "storage_url": "gs://geminisprint26del-4619-careloop-docs-8f4a2c/seed/Old_Rx_Telmisartan_Oct.jpg",
            "extracted_metadata": {
                "filename": "Old_Rx_Telmisartan_Oct.jpg",
                "subtitle": "Past Rx Photo • Telmisartan 40 mg",
                "biomarkers": [],
            },
        }
    )

    rohan_diet_rules = {
        "restrictions": ["low_sodium", "diabetic_low_gi"],
        "guidelines": [
            "Strict low-sodium (< 1.5 g/day): avoid pickles, papad, and packaged namkeen.",
            "Low-GI diabetic plate: replace polished white rice with 2 phulkas or ragi.",
            "Zero added sugar in tea/coffee; limit fruits to 1 small guava or papaya.",
            "15-minute slow post-meal walk only after ECG clearance.",
        ],
        "medication_schedules": [
            {
                "time_label": "08:00 AM",
                "time_24h": "08:00",
                "start_date": "2026-12-19",
                "end_date": "2027-01-17",
                "recurrence_rule": "DAILY",
                "linked_item": "Telmisartan 40 mg",
                "recurrence": "Daily • 19 Dec - 17 Jan",
                "instruction": "Telmisartan 40 mg • OD (Morning)",
            },
            {
                "time_label": "01:30 & 08:30 PM",
                "time_24h": "13:30",
                "start_date": "2026-12-19",
                "end_date": "2027-01-17",
                "recurrence_rule": "TWICE_DAILY",
                "linked_item": "Metformin SR 500 mg",
                "recurrence": "Twice Daily • 19 Dec - 17 Jan",
                "instruction": "Metformin SR 500 mg • BD (After meals)",
            },
            {
                "time_label": "10:00 PM",
                "time_24h": "22:00",
                "start_date": "2026-12-19",
                "end_date": "2027-01-17",
                "recurrence_rule": "DAILY",
                "linked_item": "Atorvastatin 20 mg",
                "recurrence": "Daily • 19 Dec - 17 Jan",
                "instruction": "Atorvastatin 20 mg • HS (Bedtime)",
            },
        ],
        "dietary_schedules": [
            {
                "time_label": "08:30 AM",
                "time_24h": "08:30",
                "start_date": "2026-12-19",
                "end_date": "2027-01-17",
                "recurrence_rule": "DAILY",
                "linked_item": "Low-GI diabetic plate: replace polished white rice with 2 phulkas or ragi.",
                "recurrence": "Daily • 19 Dec - 17 Jan",
                "instruction": "Low-GI breakfast (2 phulkas/ragi, zero sugar tea)",
            },
            {
                "time_label": "01:00 PM",
                "time_24h": "13:00",
                "start_date": "2026-12-19",
                "end_date": "2027-01-17",
                "recurrence_rule": "DAILY",
                "linked_item": "Strict low-sodium (< 1.5 g/day): avoid pickles, papad, and packaged namkeen.",
                "recurrence": "Daily • 19 Dec - 17 Jan",
                "instruction": "Low-sodium lunch (< 1.5 g/day, no pickles/papad)",
            },
        ],
        "guidelines_schedules": [
            {
                "time_label": "07:00 AM",
                "time_24h": "07:00",
                "start_date": "2026-12-19",
                "end_date": "2027-01-17",
                "recurrence_rule": "DAILY",
                "linked_item": "Home BP & fasting glucose check before medication",
                "recurrence": "Daily • 19 Dec - 17 Jan",
                "instruction": "Home BP & fasting glucose check before medication",
            },
            {
                "time_label": "08:15 PM",
                "time_24h": "20:15",
                "start_date": "2026-12-19",
                "end_date": "2027-01-17",
                "recurrence_rule": "DAILY",
                "linked_item": "15-minute slow post-meal walk only after ECG clearance.",
                "recurrence": "Daily • 19 Dec - 17 Jan",
                "instruction": "15-minute slow post-meal walk (post ECG clearance)",
            },
        ],
        "medication_checks": {},
        "followup_appointment": {
            "date": "2026-12-25",
            "time": "10:30",
            "mode": "In-Clinic OPD",
            "notes": "Follow-up ECG, BP & Fasting Blood Glucose review with Dr. Sharma",
        },
    }

    # Episode 1: Rohan Deshmukh — PENDING_DOCTOR_REVIEW (Urgent, ready for Doctor Verification)
    repo.create_or_update_episode(
        {
            "id": "ep-rohan-001",
            "patient_id": "pat-rohan-001",
            "doctor_id": doctor["id"],
            "status": "PENDING_DOCTOR_REVIEW",
            "is_urgent": True,
            "urgent_reason": "Urgent: High BP (164/98 mmHg) & Exertional Chest Heaviness",
            "diet_rules": rohan_diet_rules,
            "created_at": now - timedelta(minutes=28),
        }
    )
    repo.upsert_context_snapshot(
        {
            "episode_id": "ep-rohan-001",
            "patient_id": "pat-rohan-001",
            "longitudinal_summary": {
                "chronic_conditions": [
                    "Type 2 Diabetes Mellitus (6 yrs)",
                    "Essential Hypertension",
                ],
                "past_medications": ["Telmisartan 40 mg OD", "Metformin 500 mg BD"],
                "allergies": ["Sulfa drugs (mild rash)"],
                "key_trends": (
                    "HbA1c worsened from 7.8% (Aug) to 8.6% (Dec) due to missed evening Metformin "
                    "doses and high-sodium dietary intake; clinic BP today elevated at 164/98 mmHg."
                ),
                "clinical_plan_draft": (
                    "1. Order immediate 12-lead ECG & Quantitative Troponin-I rule-out.\n"
                    "2. Continue Telmisartan 40 mg OD; reinforce Metformin SR 500 mg BD + Atorvastatin 20 mg HS.\n"
                    "3. Enforce <1.5 g/day sodium & low-GI diabetic meal guard with 7-day OPD follow-up."
                ),
            },
            "source_document_ids": [doc1["id"], doc2["id"]],
        }
    )
    repo.upsert_soap_note(
        {
            "episode_id": "ep-rohan-001",
            "subjective": (
                "54M reports 3 days of mild exertional chest heaviness when climbing stairs and "
                "morning occipital headache (Marathi voice intake: 'जिना चढताना छातीत जडपणा जाणवतो'). "
                "Admits skipping evening Metformin doses over the past 3 weeks."
            ),
            "objective_biomarkers": doc1["extracted_metadata"]["biomarkers"],
            "red_flags": [
                {
                    "severity": "CRITICAL",
                    "title": "Hypertensive Urgency + Exertional Chest Heaviness",
                    "detail": (
                        "BP 164/98 mmHg with new exertional chest heaviness requires immediate "
                        "12-lead ECG and Troponin-I rule-out before discharge."
                    ),
                },
                {
                    "severity": "WARNING",
                    "title": "Uncontrolled Type 2 Diabetes Mellitus",
                    "detail": "HbA1c rose from 7.8% to 8.6% over 4 months; adherence gap flagged in vernacular intake.",
                },
                {
                    "severity": "GOOD",
                    "title": "Normal Oxygenation & Resting Heart Rate",
                    "detail": "SpO2 98% on room air and resting HR 84 bpm; no resting dyspnea or pedal edema.",
                },
            ],
            "is_doctor_verified": False,
        }
    )
    repo.add_or_update_prescription(
        {
            "id": "rx-rohan-001",
            "episode_id": "ep-rohan-001",
            "uploaded_by_role": "DOCTOR",
            "raw_file_url": "gs://geminisprint26del-4619-careloop-docs-8f4a2c/seed/Rohan_Deshmukh_Rx_18Dec.pdf",
            "source_language": "mr",
            "digitized_items": [
                {
                    "medicine_name": "Telmisartan",
                    "dose": "40 mg",
                    "frequency": "OD (Morning)",
                    "timing": "30 days",
                    "context_note": "सकाळी नाश्त्यानंतर १ गोळी (1 tablet every morning after breakfast for BP).",
                },
                {
                    "medicine_name": "Metformin SR",
                    "dose": "500 mg",
                    "frequency": "BD (After meals)",
                    "timing": "30 days",
                    "context_note": "दुपारी आणि रात्री जेवणानंतर १ गोळी (After lunch & dinner for sugar control).",
                },
                {
                    "medicine_name": "Atorvastatin",
                    "dose": "20 mg",
                    "frequency": "HS (Bedtime)",
                    "timing": "30 days",
                    "context_note": "रात्री झोपण्यापूर्वी १ गोळी (1 tablet at bedtime for heart/cholesterol).",
                },
            ],
            "diet_restrictions": ["low_sodium", "diabetic_low_gi"],
            "is_verified": False,
        }
    )

    # Episode 2: Meera Nair — Urgent Hypoglycemia, Intake Pending
    repo.create_or_update_episode(
        {
            "id": "ep-meera-002",
            "patient_id": "pat-meera-002",
            "doctor_id": doctor["id"],
            "status": "INTAKE_IN_PROGRESS",
            "is_urgent": True,
            "urgent_reason": "Urgent: Post-Meal Hypoglycemia (RBS 62 mg/dL)",
            "diet_rules": {
                "restrictions": ["renal", "diabetic_balanced"],
                "guidelines": [
                    "Keep 15g fast-acting glucose / 3 glucose biscuits handy for RBS < 70 mg/dL.",
                    "Renal-safe moderate protein; avoid potassium-heavy fruit juices.",
                ],
                "medication_schedules": [
                    {
                        "time_label": "08:30 AM",
                        "time_24h": "08:30",
                        "start_date": "2026-12-19",
                        "end_date": "2027-01-02",
                        "recurrence_rule": "DAILY",
                        "linked_item": "Cilnidipine 10 mg",
                        "recurrence": "Daily • 19 Dec - 02 Jan",
                        "instruction": "Cilnidipine 10 mg after breakfast",
                    }
                ],
                "dietary_schedules": [
                    {
                        "time_label": "11:00 AM",
                        "time_24h": "11:00",
                        "start_date": "2026-12-19",
                        "end_date": "2027-01-02",
                        "recurrence_rule": "DAILY",
                        "linked_item": "Keep 15g fast-acting glucose / 3 glucose biscuits handy for RBS < 70 mg/dL.",
                        "recurrence": "Daily • 19 Dec - 02 Jan",
                        "instruction": "Mid-morning complex carb snack to prevent hypoglycemia",
                    }
                ],
                "guidelines_schedules": [
                    {
                        "time_label": "07:30 AM",
                        "time_24h": "07:30",
                        "start_date": "2026-12-19",
                        "end_date": "2027-01-02",
                        "recurrence_rule": "DAILY",
                        "linked_item": "Pre-meal glucometer check (hold Glimepiride if < 80 mg/dL)",
                        "recurrence": "Daily • 19 Dec - 02 Jan",
                        "instruction": "Pre-meal glucometer check",
                    }
                ],
            },
            "created_at": now - timedelta(minutes=19),
        }
    )
    repo.upsert_soap_note(
        {
            "episode_id": "ep-meera-002",
            "subjective": "61F reports sweating and dizziness 2 hours after lunch; home glucometer RBS 62 mg/dL.",
            "objective_biomarkers": [
                {
                    "name": "Random Blood Sugar",
                    "observed": "62 mg/dL",
                    "reference": "70-140 mg/dL",
                    "date": "18 Dec",
                    "source": "Clinic Glucometer",
                    "flag": "Critical",
                }
            ],
            "red_flags": [
                {
                    "severity": "CRITICAL",
                    "title": "Symptomatic Post-Meal Hypoglycemia on Sulfonylurea",
                    "detail": "Hold Glimepiride 1 mg immediately; review CKD Stage 2 renal clearance.",
                }
            ],
            "is_doctor_verified": False,
        }
    )
    repo.add_or_update_prescription(
        {
            "id": "rx-meera-002",
            "episode_id": "ep-meera-002",
            "uploaded_by_role": "DOCTOR",
            "raw_file_url": "manual://draft-meera",
            "source_language": "en",
            "digitized_items": [
                {
                    "medicine_name": "Cilnidipine",
                    "dose": "10 mg",
                    "frequency": "OD (Morning)",
                    "timing": "14 days",
                    "context_note": "Take 1 tablet after breakfast; Glimepiride held per physician.",
                }
            ],
            "diet_restrictions": ["renal", "diabetic_balanced"],
            "is_verified": False,
        }
    )

    # Episode 3: Anita Devi — Follow-up, Intake Complete
    repo.create_or_update_episode(
        {
            "id": "ep-anita-003",
            "patient_id": "pat-anita-003",
            "doctor_id": doctor["id"],
            "status": "PENDING_DOCTOR_REVIEW",
            "is_urgent": False,
            "urgent_reason": None,
            "diet_rules": {
                "restrictions": ["low_saturated_fat"],
                "guidelines": [
                    "Take Thyroxine 50 mcg on empty stomach 45 mins before morning tea.",
                    "Limit deep-fried snacks and ghee to < 1 tsp/day for lipid control.",
                ],
                "medication_schedules": [
                    {
                        "time_label": "06:30 AM",
                        "time_24h": "06:30",
                        "start_date": "2026-12-19",
                        "end_date": "2027-01-17",
                        "recurrence_rule": "DAILY",
                        "linked_item": "Thyroxine Sodium 50 mcg",
                        "recurrence": "Daily • 19 Dec - 17 Jan",
                        "instruction": "Empty stomach 45 mins before tea/breakfast",
                    }
                ],
                "dietary_schedules": [],
                "guidelines_schedules": [],
            },
            "created_at": now - timedelta(hours=18),
        }
    )
    repo.add_or_update_prescription(
        {
            "id": "rx-anita-003",
            "episode_id": "ep-anita-003",
            "uploaded_by_role": "DOCTOR",
            "raw_file_url": "manual://draft-anita",
            "source_language": "hi",
            "digitized_items": [
                {
                    "medicine_name": "Thyroxine Sodium",
                    "dose": "50 mcg",
                    "frequency": "OD (Empty Stomach)",
                    "timing": "30 days",
                    "context_note": "सुबह खाली पेट चाय से 45 मिनट पहले 1 गोली।",
                },
                {
                    "medicine_name": "Rosuvastatin",
                    "dose": "10 mg",
                    "frequency": "HS (Bedtime)",
                    "timing": "30 days",
                    "context_note": "रात को सोने से पहले 1 गोली।",
                },
            ],
            "diet_restrictions": ["low_saturated_fat"],
            "is_verified": False,
        }
    )
    repo.upsert_soap_note(
        {
            "episode_id": "ep-anita-003",
            "subjective": "Routine thyroid & lipid panel follow-up; mild evening fatigue, no chest pain.",
            "objective_biomarkers": [
                {
                    "name": "TSH",
                    "observed": "3.4 mIU/L",
                    "reference": "0.4-4.0 mIU/L",
                    "date": "16 Dec",
                    "source": "Lal PathLabs PDF",
                    "flag": "Normal",
                }
            ],
            "red_flags": [
                {
                    "severity": "GOOD",
                    "title": "Euthyroid on Thyroxine 50 mcg",
                    "detail": "TSH normalized from 6.8 to 3.4 mIU/L over 12 weeks.",
                }
            ],
            "is_doctor_verified": False,
        }
    )

    # Episode 4: Vikram Singh — Post-Op Day 4, Intake Pending
    repo.create_or_update_episode(
        {
            "id": "ep-vikram-004",
            "patient_id": "pat-vikram-004",
            "doctor_id": doctor["id"],
            "status": "INTAKE_IN_PROGRESS",
            "is_urgent": False,
            "urgent_reason": None,
            "diet_rules": {"restrictions": ["post_op", "high_protein_soft"]},
            "created_at": now - timedelta(days=2),
        }
    )

    # Episode 5: Suresh Patel — ACTIVE_RECOVERY (Already Verified by Doctor — live recovery demo!)
    suresh_verified_time = now - timedelta(days=3)
    repo.create_or_update_episode(
        {
            "id": "ep-suresh-005",
            "patient_id": "pat-suresh-005",
            "doctor_id": doctor["id"],
            "status": "ACTIVE_RECOVERY",
            "is_urgent": False,
            "urgent_reason": None,
            "diet_rules": {
                "restrictions": ["diabetic_low_gi", "low_sodium"],
                "guidelines": [
                    "2 phulkas + moong dal + green sabzi; avoid white rice at dinner.",
                    "Avoid achar, papad, and salted namkeen (< 1.5 g sodium/day).",
                    "20-minute brisk morning walk daily.",
                ],
                "medication_checks": {"Metformin SR|MORNING": True},
                "medication_schedules": [
                    {
                        "time_label": "08:00 AM",
                        "time_24h": "08:00",
                        "start_date": "2026-12-16",
                        "end_date": "2027-01-15",
                        "recurrence_rule": "DAILY",
                        "linked_item": "Metformin SR 500 mg",
                        "recurrence": "Daily • 16 Dec - 15 Jan",
                        "instruction": "Metformin SR 500 mg after breakfast & dinner",
                    },
                    {
                        "time_label": "10:00 PM",
                        "time_24h": "22:00",
                        "start_date": "2026-12-16",
                        "end_date": "2027-01-15",
                        "recurrence_rule": "DAILY",
                        "linked_item": "Atorvastatin 20 mg",
                        "recurrence": "Daily • 16 Dec - 15 Jan",
                        "instruction": "Atorvastatin 20 mg before bedtime",
                    },
                ],
                "dietary_schedules": [
                    {
                        "time_label": "01:00 PM",
                        "time_24h": "13:00",
                        "start_date": "2026-12-16",
                        "end_date": "2027-01-15",
                        "recurrence_rule": "DAILY",
                        "linked_item": "2 phulkas + moong dal + green sabzi; avoid white rice at dinner.",
                        "recurrence": "Daily • 16 Dec - 15 Jan",
                        "instruction": "Low-GI lunch & dinner plate (< 1.5 g sodium/day)",
                    }
                ],
                "guidelines_schedules": [
                    {
                        "time_label": "07:00 AM",
                        "time_24h": "07:00",
                        "start_date": "2026-12-16",
                        "end_date": "2027-01-15",
                        "recurrence_rule": "DAILY",
                        "linked_item": "20-minute brisk morning walk daily.",
                        "recurrence": "Daily • 16 Dec - 15 Jan",
                        "instruction": "20-minute brisk morning walk daily",
                    }
                ],
                "followup_appointment": {
                    "date": "2027-01-11",
                    "time": "10:00",
                    "mode": "In-Clinic OPD",
                    "notes": "30-day lipid & glycemic review with Dr. Sharma",
                },
                "workspace_sync": {
                    "mode": "auto_patient_calendar_sync",
                    "calendar_target": "PATIENT_CALENDAR_ONLY",
                    "patient_calendar_email": "suresh.patel@example.com",
                    "doctor_calendar_untouched": True,
                    "auto_synced_to_patient_calendar": True,
                    "live_pushed_events_count": 4,
                    "docs_exported": True,
                    "google_doc_url": "https://docs.google.com/document/d/careloop-verified-suresh/preview",
                    "calendar_scheduled": True,
                    "followup_scheduled_for": "2027-01-11 at 10:00 (In-Clinic OPD) — 30-day lipid & glycemic review",
                    "gmail_sent": True,
                    "gmail_message_id": "auto-gmail-suresh05",
                    "summary_preview": (
                        "CARELOOP AI — DOCTOR-VERIFIED RECOVERY SUMMARY\n"
                        "Clinic: CareLoop Multispecialty OPD, Mumbai\n"
                        "Verified By: Dr. Ananya Sharma, MD\n"
                        "Patient: Suresh Patel (52M • UHID CL-2026-0350)\n"
                        "Status: ACTIVE_RECOVERY (Doctor-Verified)\n\n"
                        "1. CLINICAL INTAKE & LONGITUDINAL SUMMARY\n"
                        "Known Type 2 Diabetes Mellitus & Stable CAD. Asymptomatic on current "
                        "regimen; HbA1c on-target at 6.9%, BP 124/78 mmHg, walking 25 mins daily.\n\n"
                        "2. DOCTOR-VERIFIED PRESCRIPTION\n"
                        "• Metformin SR 500 mg — BD (Morning & Night)\n"
                        "  Instructions: सुबह नाश्ते और रात के खाने के बाद 1 गोली।\n"
                        "• Aspirin 75 mg — OD (Afternoon)\n"
                        "  Instructions: दोपहर के खाने के बाद 1 गोली।\n"
                        "• Atorvastatin 20 mg — HS (Night)\n"
                        "  Instructions: रात को सोने से पहले 1 गोली।\n\n"
                        "3. CLINICAL DIETARY & RECOVERY GUIDELINES\n"
                        "• 2 phulkas + moong dal + green sabzi; avoid white rice at dinner.\n"
                        "• Avoid achar, papad, and salted namkeen (< 1.5 g sodium/day).\n"
                        "• 20-minute brisk morning walk daily.\n\n"
                        "4. FOLLOW-UP OPD APPOINTMENT (PATIENT CALENDAR ONLY)\n"
                        "• 2027-01-11 at 10:00 AM (In-Clinic OPD) — 30-day lipid & glycemic review\n"
                        "• Auto-Synced Directly to: suresh.patel@example.com"
                    ),
                    "calendar_events": [
                        {
                            "category": "FOLLOWUP_OPD",
                            "title": "OPD Follow-Up (In-Clinic OPD): Dr. Ananya Sharma, MD",
                            "schedule": "10:00 (2027-01-11 → 2027-01-11)",
                            "recurrence": "One-Time OPD Visit",
                            "target_calendar": "Patient Calendar Only (suresh.patel@example.com)",
                            "patient_calendar_only": True,
                            "auto_synced": True,
                            "sync_status": "Auto-Added to Patient Calendar",
                            "add_to_google_calendar_url": "https://calendar.google.com/calendar/render?action=TEMPLATE&text=CareLoop+OPD+Follow-Up%3A+Suresh+Patel&dates=20270111T100000/20270111T110000",
                        },
                        {
                            "category": "MEDICATION",
                            "title": "CareLoop Medication: Metformin SR 500 mg",
                            "schedule": "08:00 (2026-12-16 → 2027-01-15)",
                            "recurrence": "Daily • 16 Dec - 15 Jan",
                            "target_calendar": "Patient Calendar Only (suresh.patel@example.com)",
                            "patient_calendar_only": True,
                            "auto_synced": True,
                            "sync_status": "Auto-Added to Patient Calendar",
                            "add_to_google_calendar_url": "https://calendar.google.com/calendar/render?action=TEMPLATE&text=CareLoop+Medication%3A+Metformin+SR+500+mg&dates=20261216T080000/20261216T090000&recur=RRULE%3AFREQ%3DDAILY%3BCOUNT%3D30",
                        },
                        {
                            "category": "DIET",
                            "title": "CareLoop Diet: 2 phulkas + moong dal + green sabzi",
                            "schedule": "13:00 (2026-12-16 → 2027-01-15)",
                            "recurrence": "Daily • 16 Dec - 15 Jan",
                            "target_calendar": "Patient Calendar Only (suresh.patel@example.com)",
                            "patient_calendar_only": True,
                            "auto_synced": True,
                            "sync_status": "Auto-Added to Patient Calendar",
                            "add_to_google_calendar_url": "https://calendar.google.com/calendar/render?action=TEMPLATE&text=CareLoop+Diet%3A+Low-GI+Thali&dates=20261216T130000/20261216T140000&recur=RRULE%3AFREQ%3DDAILY%3BCOUNT%3D30",
                        },
                        {
                            "category": "GUIDELINE",
                            "title": "CareLoop Guideline: 20-minute brisk morning walk daily",
                            "schedule": "07:00 (2026-12-16 → 2027-01-15)",
                            "recurrence": "Daily • 16 Dec - 15 Jan",
                            "target_calendar": "Patient Calendar Only (suresh.patel@example.com)",
                            "patient_calendar_only": True,
                            "auto_synced": True,
                            "sync_status": "Auto-Added to Patient Calendar",
                            "add_to_google_calendar_url": "https://calendar.google.com/calendar/render?action=TEMPLATE&text=CareLoop+Guideline%3A+Morning+Walk&dates=20261216T070000/20261216T080000&recur=RRULE%3AFREQ%3DDAILY%3BCOUNT%3D30",
                        },
                    ],
                },
            },
            "created_at": now - timedelta(days=3, hours=1),
            "verified_at": suresh_verified_time,
        }
    )
    repo.upsert_context_snapshot(
        {
            "episode_id": "ep-suresh-005",
            "patient_id": "pat-suresh-005",
            "longitudinal_summary": {
                "chronic_conditions": ["Type 2 Diabetes Mellitus", "Stable CAD"],
                "past_medications": ["Metformin SR 500 mg BD", "Atorvastatin 20 mg HS"],
                "allergies": ["NKDA"],
                "key_trends": "Stable glycemic control (HbA1c 6.9%) and controlled BP (124/78 mmHg).",
                "clinical_plan_draft": "Continue current cardioprotective & glycemic regimen; 30-day refill.",
            },
            "source_document_ids": [],
        }
    )
    repo.upsert_soap_note(
        {
            "episode_id": "ep-suresh-005",
            "subjective": "Medication Refill: Metformin & Statin. Asymptomatic, walking 25 mins daily.",
            "objective_biomarkers": [
                {
                    "name": "HbA1c",
                    "observed": "6.9%",
                    "reference": "< 7.0% (Target)",
                    "date": "11 Dec",
                    "source": "Metropolis PDF",
                    "flag": "Normal",
                }
            ],
            "red_flags": [
                {
                    "severity": "GOOD",
                    "title": "On-Target Glycemic & BP Control",
                    "detail": "Cleared for active home recovery companion.",
                }
            ],
            "is_doctor_verified": True,
        }
    )
    repo.add_or_update_prescription(
        {
            "id": "rx-suresh-005",
            "episode_id": "ep-suresh-005",
            "uploaded_by_role": "DOCTOR",
            "raw_file_url": "gs://geminisprint26del-4619-careloop-docs-8f4a2c/seed/Suresh_Patel_Verified_Rx.pdf",
            "source_language": "hi",
            "digitized_items": [
                {
                    "medicine_name": "Metformin SR",
                    "dose": "500 mg",
                    "frequency": "BD (Morning & Night)",
                    "timing": "Morning / Night",
                    "context_note": "सुबह नाश्ते और रात के खाने के बाद 1 गोली (Take after breakfast & dinner).",
                },
                {
                    "medicine_name": "Aspirin",
                    "dose": "75 mg",
                    "frequency": "OD (Afternoon)",
                    "timing": "Afternoon",
                    "context_note": "दोपहर के खाने के बाद 1 गोली (Take after lunch).",
                },
                {
                    "medicine_name": "Atorvastatin",
                    "dose": "20 mg",
                    "frequency": "HS (Night)",
                    "timing": "Night",
                    "context_note": "रात को सोने से पहले 1 गोली (Take before bedtime).",
                },
            ],
            "diet_restrictions": ["diabetic_low_gi", "low_sodium"],
            "is_verified": True,
        }
    )
    repo.add_recovery_log(
        {
            "id": "rlog-suresh-001",
            "episode_id": "ep-suresh-005",
            "log_type": "MEAL_CHECK",
            "photo_url": "local://seed/home_thali_phulka_dal.jpg",
            "verdict": "GREEN",
            "ai_feedback": (
                "Green — Homemade 2 whole-wheat phulkas, palak moong dal, and cucumber salad "
                "matches Dr. Ananya Sharma's low-GI, low-sodium recovery diet."
            ),
            "triggered_urgent_flag": False,
        }
    )

    # Episode 6 & 7: Scheduled / Awaiting Arrival
    repo.create_or_update_episode(
        {
            "id": "ep-priya-006",
            "patient_id": "pat-priya-006",
            "doctor_id": doctor["id"],
            "status": "PENDING_DOCTOR_REVIEW",
            "is_urgent": False,
            "urgent_reason": None,
            "diet_rules": {"restrictions": ["iron_rich"]},
            "created_at": now - timedelta(minutes=5),
        }
    )
    repo.create_or_update_episode(
        {
            "id": "ep-arjun-007",
            "patient_id": "pat-arjun-007",
            "doctor_id": doctor["id"],
            "status": "INTAKE_IN_PROGRESS",
            "is_urgent": False,
            "urgent_reason": None,
            "diet_rules": {},
            "created_at": now - timedelta(minutes=2),
        }
    )
