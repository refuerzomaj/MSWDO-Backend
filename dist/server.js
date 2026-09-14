"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const db_1 = require("./db");
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// ======================================================
// ROOT
// ======================================================
app.get("/", (req, res) => {
    res.json({
        message: "MSWDO backend is running",
    });
});
// ======================================================
// TEST DATABASE
// ======================================================
app.get("/api/test-db", async (req, res) => {
    try {
        const result = await db_1.db.query("SELECT NOW()");
        res.json({
            success: true,
            message: "PostgreSQL connected successfully!",
            databaseTime: result.rows[0].now,
        });
    }
    catch (error) {
        console.error("DATABASE TEST ERROR:", error);
        res.status(500).json({
            success: false,
            message: "PostgreSQL connection failed",
            error: error instanceof Error ? error.message : String(error),
        });
    }
});
// ======================================================
// POST - CREATE CERTIFICATION
// ======================================================
app.post("/api/certifications", async (req, res) => {
    const client = await db_1.db.connect();
    try {
        const { type, 
        // PERSON DETAILS
        firstName, middleName, lastName, suffix, age, civilStatus, barangay, address, contactNo, gender, 
        // SOCIAL CASE STUDY
        dateOfBirth, birthplace, occupation, educationalAttainment, targetInstitution, medicalCondition, 
        // FAMILY INCOME
        requestedDate, 
        // INTER-AGENCY
        referredTo, clinicalData: clinicalDataValue, reasonForReferral, placeToRefer, servicesNeeded, referralRemarks, 
        // FAMILY
        familyMembers, } = req.body;
        // ==================================================
        // VALIDATE TYPE
        // ==================================================
        const allowedTypes = [
            "Social Case Study Report",
            "Inter-Agency Referral Form",
            "Certificate of Family Income",
        ];
        if (!allowedTypes.includes(type)) {
            return res.status(400).json({
                success: false,
                message: "Invalid certification type.",
            });
        }
        // ==================================================
        // VALIDATE PERSON
        // ==================================================
        if (!firstName?.trim()) {
            return res.status(400).json({
                success: false,
                message: "First name is required.",
            });
        }
        if (!lastName?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Last name is required.",
            });
        }
        if (age === undefined || age === null || age === "") {
            return res.status(400).json({
                success: false,
                message: "Age is required.",
            });
        }
        if (!civilStatus?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Civil status is required.",
            });
        }
        // ==================================================
        // START TRANSACTION
        // ==================================================
        await client.query("BEGIN");
        // ==================================================
        // 1. PERSON DETAILS
        // ==================================================
        const personResult = await client.query(`
      INSERT INTO person_details (
        first_name,
        middle_name,
        last_name,
        suffix,
        age,
        legal_status,
        barangay,
        complete_address,
        phone_number,
        gender
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING id
      `, [
            firstName.trim(),
            middleName?.trim() || null,
            lastName.trim(),
            suffix?.trim() || null,
            Number(age),
            civilStatus.trim(),
            barangay?.trim() || null,
            address?.trim() || null,
            contactNo?.trim() || null,
            gender?.trim() || null,
        ]);
        const personId = Number(personResult.rows[0].id);
        // ==================================================
        // 2. CERTIFICATE OF FAMILY INCOME
        // ==================================================
        if (type === "Certificate of Family Income") {
            const issuanceDate = requestedDate || new Date().toISOString().slice(0, 10);
            const certificateResult = await client.query(`
        INSERT INTO cert_family_income (
          person_id,
          issuance_date
        )
        VALUES ($1,$2)
        RETURNING id
        `, [personId, issuanceDate]);
            const certificateId = Number(certificateResult.rows[0].id);
            await client.query("COMMIT");
            return res.status(201).json({
                success: true,
                message: "Certificate of Family Income saved successfully.",
                personId,
                certificateId,
            });
        }
        // ==================================================
        // 3. INTER-AGENCY REFERRAL
        // ==================================================
        if (type === "Inter-Agency Referral Form") {
            /*
             * cert_inter_agency only has:
             *
             * id
             * person_id
             * clinical_data
             *
             * Therefore the referral information is stored
             * inside the existing clinical_data column.
             */
            const clinicalData = JSON.stringify({
                referredTo: referredTo || "",
                clinicalData: clinicalDataValue || "",
                reasonForReferral: reasonForReferral || "",
                placeToRefer: placeToRefer || "",
                servicesNeeded: servicesNeeded || "",
                referralRemarks: referralRemarks || "",
            });
            const certificateResult = await client.query(`
        INSERT INTO cert_inter_agency (
          person_id,
          clinical_data
        )
        VALUES ($1,$2)
        RETURNING id
        `, [personId, clinicalData]);
            const certificateId = Number(certificateResult.rows[0].id);
            await client.query("COMMIT");
            return res.status(201).json({
                success: true,
                message: "Inter-Agency Referral Form saved successfully.",
                personId,
                certificateId,
            });
        }
        // ==================================================
        // 4. SOCIAL CASE STUDY
        // ==================================================
        if (type === "Social Case Study Report") {
            if (!dateOfBirth) {
                await client.query("ROLLBACK");
                return res.status(400).json({
                    success: false,
                    message: "Date of birth is required.",
                });
            }
            if (!occupation?.trim()) {
                await client.query("ROLLBACK");
                return res.status(400).json({
                    success: false,
                    message: "Occupation is required.",
                });
            }
            if (!educationalAttainment?.trim()) {
                await client.query("ROLLBACK");
                return res.status(400).json({
                    success: false,
                    message: "Educational attainment is required.",
                });
            }
            const certificateResult = await client.query(`
        INSERT INTO cert_socialcase_study (
          person_id,
          birthday,
          birth_place,
          occupation,
          education,
          target_institution,
          medical_condition
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7)
        RETURNING id
        `, [
                personId,
                dateOfBirth,
                birthplace?.trim() || null,
                occupation.trim(),
                educationalAttainment.trim(),
                targetInstitution?.trim() || null,
                medicalCondition?.trim() || null,
            ]);
            const socialcaseId = Number(certificateResult.rows[0].id);
            // ==================================================
            // FAMILY MEMBERS
            // ==================================================
            if (Array.isArray(familyMembers)) {
                for (const member of familyMembers) {
                    if (!member.name?.trim()) {
                        continue;
                    }
                    await client.query(`
            INSERT INTO socialcase_family (
              cert_socialcase_id,
              full_name,
              age,
              civil_status,
              relationship,
              education,
              occupation,
              income
            )
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
            `, [
                        socialcaseId,
                        member.name.trim(),
                        member.age !== undefined &&
                            member.age !== null &&
                            member.age !== ""
                            ? Number(member.age)
                            : null,
                        member.civilStatus?.trim() || null,
                        member.relationship?.trim() || null,
                        member.educationalAttainment?.trim() || null,
                        member.occupation?.trim() || null,
                        member.income !== undefined &&
                            member.income !== null &&
                            member.income !== ""
                            ? String(member.income).trim()
                            : null,
                    ]);
                }
            }
            await client.query("COMMIT");
            return res.status(201).json({
                success: true,
                message: "Social Case Study saved successfully.",
                personId,
                certificateId: socialcaseId,
            });
        }
        await client.query("ROLLBACK");
        return res.status(400).json({
            success: false,
            message: "Unsupported certification type.",
        });
    }
    catch (error) {
        try {
            await client.query("ROLLBACK");
        }
        catch (rollbackError) {
            console.error("ROLLBACK ERROR:", rollbackError);
        }
        console.error("SAVE CERTIFICATION ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error instanceof Error
                ? error.message
                : "Failed to save certification.",
        });
    }
    finally {
        client.release();
    }
});
// ======================================================
// GET - ALL SAVED CERTIFICATIONS
// ======================================================
app.get("/api/certifications", async (req, res) => {
    try {
        const result = await db_1.db.query(`
      SELECT
        p.id AS person_id,

        p.first_name,
        p.middle_name,
        p.last_name,
        p.suffix,
        p.age,
        p.legal_status,
        p.barangay,
        p.complete_address,
        p.phone_number,
        p.gender,

        -- DATE CREATED
        p.created_at,

        sci.id AS socialcase_id,
        sci.birthday,
        sci.birth_place,
        sci.occupation AS socialcase_occupation,
        sci.education AS socialcase_education,
        sci.target_institution,
        sci.medical_condition,

        iar.id AS interagency_id,
        iar.clinical_data,

        cfi.id AS family_income_id,
        cfi.issuance_date

      FROM person_details p

      LEFT JOIN cert_socialcase_study sci
        ON sci.person_id = p.id

      LEFT JOIN cert_inter_agency iar
        ON iar.person_id = p.id

      LEFT JOIN cert_family_income cfi
        ON cfi.person_id = p.id

      WHERE
        sci.id IS NOT NULL
        OR iar.id IS NOT NULL
        OR cfi.id IS NOT NULL

      ORDER BY p.created_at DESC, p.id DESC
    `);
        const certificates = [];
        for (const row of result.rows) {
            // ==================================================
            // DETERMINE TYPE
            // ==================================================
            let type;
            if (row.socialcase_id) {
                type = "Social Case Study Report";
            }
            else if (row.interagency_id) {
                type = "Inter-Agency Referral Form";
            }
            else {
                type = "Certificate of Family Income";
            }
            // ==================================================
            // FAMILY MEMBERS
            // ==================================================
            let familyMembers = [];
            if (row.socialcase_id) {
                const familyResult = await db_1.db.query(`
          SELECT
            id,
            full_name,
            age,
            civil_status,
            relationship,
            education,
            occupation,
            income
          FROM socialcase_family
          WHERE cert_socialcase_id = $1
          ORDER BY id ASC
          `, [row.socialcase_id]);
                familyMembers = familyResult.rows.map((member) => ({
                    id: String(member.id),
                    name: member.full_name || "",
                    age: member.age !== null && member.age !== undefined
                        ? Number(member.age)
                        : 0,
                    civilStatus: member.civil_status || "",
                    relationship: member.relationship || "",
                    educationalAttainment: member.education || "",
                    occupation: member.occupation || "",
                    income: member.income !== null && member.income !== undefined
                        ? String(member.income)
                        : "",
                }));
            }
            // ==================================================
            // INTER-AGENCY DATA
            // ==================================================
            let referredTo = "";
            let clinicalDataValue = "";
            let reasonForReferral = "";
            let placeToRefer = "";
            let servicesNeeded = "";
            let referralRemarks = "";
            if (row.clinical_data) {
                try {
                    const parsed = JSON.parse(String(row.clinical_data));
                    referredTo = parsed.referredTo || "";
                    clinicalDataValue = parsed.clinicalData || "";
                    reasonForReferral = parsed.reasonForReferral || "";
                    placeToRefer = parsed.placeToRefer || "";
                    servicesNeeded = parsed.servicesNeeded || "";
                    referralRemarks = parsed.referralRemarks || "";
                }
                catch {
                    /*
                     * Support old records that were stored as:
                     *
                     * Referred To: ...
                     * Reason for Referral: ...
                     * Services Needed: ...
                     * Remarks: ...
                     */
                    const lines = String(row.clinical_data).split("\n");
                    for (const line of lines) {
                        if (line.startsWith("Referred To:")) {
                            referredTo = line.replace("Referred To:", "").trim();
                        }
                        if (line.startsWith("Reason for Referral:")) {
                            reasonForReferral = line
                                .replace("Reason for Referral:", "")
                                .trim();
                        }
                        if (line.startsWith("Services Needed:")) {
                            servicesNeeded = line.replace("Services Needed:", "").trim();
                        }
                        if (line.startsWith("Remarks:")) {
                            referralRemarks = line.replace("Remarks:", "").trim();
                        }
                    }
                }
            }
            // ==================================================
            // DATE CREATED
            // ==================================================
            // All certificate types use person_details.created_at
            const certificateDate = row.created_at
                ? new Date(row.created_at).toISOString().slice(0, 10)
                : "";
            // ==================================================
            // FRONTEND RECORD
            // ==================================================
            certificates.push({
                id: String(row.person_id),
                personId: Number(row.person_id),
                fullName: [row.first_name, row.middle_name, row.last_name, row.suffix]
                    .filter(Boolean)
                    .join(" "),
                firstName: row.first_name || "",
                middleName: row.middle_name || "",
                lastName: row.last_name || "",
                suffix: row.suffix || "",
                age: row.age !== null ? Number(row.age) : 0,
                gender: row.gender || "",
                barangay: row.barangay || "",
                address: row.complete_address || "",
                contactNo: row.phone_number || "",
                civilStatus: row.legal_status || "",
                dateOfBirth: row.birthday
                    ? new Date(row.birthday).toISOString().slice(0, 10)
                    : "",
                birthplace: row.birth_place || "",
                occupation: row.socialcase_occupation || "",
                educationalAttainment: row.socialcase_education || "",
                targetInstitution: row.target_institution || "",
                medicalCondition: row.medical_condition || "",
                // DATE CREATED
                date: certificateDate,
                createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
                type,
                socialcaseId: row.socialcase_id ? Number(row.socialcase_id) : null,
                interagencyId: row.interagency_id ? Number(row.interagency_id) : null,
                familyIncomeId: row.family_income_id
                    ? Number(row.family_income_id)
                    : null,
                requestedDate: row.issuance_date
                    ? new Date(row.issuance_date).toISOString().slice(0, 10)
                    : "",
                referredTo,
                clinicalData: clinicalDataValue,
                reasonForReferral,
                placeToRefer,
                servicesNeeded,
                referralRemarks,
                familyMembers,
            });
        }
        return res.json({
            success: true,
            certificates,
        });
    }
    catch (error) {
        console.error("GET CERTIFICATIONS ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load saved certificates.",
            error: error instanceof Error ? error.message : String(error),
        });
    }
});
// ======================================================
// GET - SINGLE CERTIFICATION
// ======================================================
app.get("/api/certifications/:personId", async (req, res) => {
    try {
        const personId = Number(req.params.personId);
        if (!Number.isInteger(personId) || personId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid person ID.",
            });
        }
        const result = await db_1.db.query(`
      SELECT
        p.id AS person_id,

        p.first_name,
        p.middle_name,
        p.last_name,
        p.suffix,
        p.age,
        p.legal_status,
        p.barangay,
        p.complete_address,
        p.phone_number,
        p.gender,

        -- DATE CREATED
        p.created_at,

        sci.id AS socialcase_id,
        sci.birthday,
        sci.birth_place,
        sci.occupation AS socialcase_occupation,
        sci.education AS socialcase_education,
        sci.target_institution,
        sci.medical_condition,

        iar.id AS interagency_id,
        iar.clinical_data,

        cfi.id AS family_income_id,
        cfi.issuance_date

      FROM person_details p

      LEFT JOIN cert_socialcase_study sci
        ON sci.person_id = p.id

      LEFT JOIN cert_inter_agency iar
        ON iar.person_id = p.id

      LEFT JOIN cert_family_income cfi
        ON cfi.person_id = p.id

      WHERE p.id = $1
      `, [personId]);
        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Certificate not found.",
            });
        }
        const row = result.rows[0];
        // ==================================================
        // DETERMINE TYPE
        // ==================================================
        let type;
        if (row.socialcase_id) {
            type = "Social Case Study Report";
        }
        else if (row.interagency_id) {
            type = "Inter-Agency Referral Form";
        }
        else if (row.family_income_id) {
            type = "Certificate of Family Income";
        }
        else {
            return res.status(404).json({
                success: false,
                message: "No certification record found for this person.",
            });
        }
        // ==================================================
        // FAMILY MEMBERS
        // ==================================================
        let familyMembers = [];
        if (row.socialcase_id) {
            const familyResult = await db_1.db.query(`
        SELECT
          id,
          full_name,
          age,
          civil_status,
          relationship,
          education,
          occupation,
          income
        FROM socialcase_family
        WHERE cert_socialcase_id = $1
        ORDER BY id ASC
        `, [row.socialcase_id]);
            familyMembers = familyResult.rows.map((member) => ({
                id: String(member.id),
                name: member.full_name || "",
                age: member.age !== null && member.age !== undefined
                    ? Number(member.age)
                    : 0,
                civilStatus: member.civil_status || "",
                relationship: member.relationship || "",
                educationalAttainment: member.education || "",
                occupation: member.occupation || "",
                income: member.income !== null && member.income !== undefined
                    ? String(member.income)
                    : "",
            }));
        }
        // ==================================================
        // INTER-AGENCY DATA
        // ==================================================
        let referredTo = "";
        let clinicalDataValue = "";
        let reasonForReferral = "";
        let placeToRefer = "";
        let servicesNeeded = "";
        let referralRemarks = "";
        if (row.clinical_data) {
            try {
                const parsed = JSON.parse(String(row.clinical_data));
                referredTo = parsed.referredTo || "";
                clinicalDataValue = parsed.clinicalData || "";
                reasonForReferral = parsed.reasonForReferral || "";
                placeToRefer = parsed.placeToRefer || "";
                servicesNeeded = parsed.servicesNeeded || "";
                referralRemarks = parsed.referralRemarks || "";
            }
            catch {
                const lines = String(row.clinical_data).split("\n");
                for (const line of lines) {
                    if (line.startsWith("Referred To:")) {
                        referredTo = line.replace("Referred To:", "").trim();
                    }
                    if (line.startsWith("Reason for Referral:")) {
                        reasonForReferral = line.replace("Reason for Referral:", "").trim();
                    }
                    if (line.startsWith("Services Needed:")) {
                        servicesNeeded = line.replace("Services Needed:", "").trim();
                    }
                    if (line.startsWith("Remarks:")) {
                        referralRemarks = line.replace("Remarks:", "").trim();
                    }
                }
            }
        }
        // ==================================================
        // DATE CREATED
        // ==================================================
        // Use person_details.created_at
        const certificateDate = row.created_at
            ? new Date(row.created_at).toISOString().slice(0, 10)
            : "";
        // ==================================================
        // RETURN CERTIFICATE
        // ==================================================
        const certificate = {
            id: String(row.person_id),
            personId: Number(row.person_id),
            fullName: [row.first_name, row.middle_name, row.last_name, row.suffix]
                .filter(Boolean)
                .join(" "),
            firstName: row.first_name || "",
            middleName: row.middle_name || "",
            lastName: row.last_name || "",
            suffix: row.suffix || "",
            age: row.age !== null ? Number(row.age) : 0,
            gender: row.gender || "",
            barangay: row.barangay || "",
            address: row.complete_address || "",
            contactNo: row.phone_number || "",
            civilStatus: row.legal_status || "",
            dateOfBirth: row.birthday
                ? new Date(row.birthday).toISOString().slice(0, 10)
                : "",
            birthplace: row.birth_place || "",
            occupation: row.socialcase_occupation || "",
            educationalAttainment: row.socialcase_education || "",
            targetInstitution: row.target_institution || "",
            medicalCondition: row.medical_condition || "",
            // DATE CREATED
            date: certificateDate,
            createdAt: row.created_at ? new Date(row.created_at).toISOString() : "",
            type,
            socialcaseId: row.socialcase_id ? Number(row.socialcase_id) : null,
            interagencyId: row.interagency_id ? Number(row.interagency_id) : null,
            familyIncomeId: row.family_income_id
                ? Number(row.family_income_id)
                : null,
            requestedDate: row.issuance_date
                ? new Date(row.issuance_date).toISOString().slice(0, 10)
                : "",
            referredTo,
            clinicalData: clinicalDataValue,
            reasonForReferral,
            placeToRefer,
            servicesNeeded,
            referralRemarks,
            familyMembers,
        };
        return res.json({
            success: true,
            certificate,
        });
    }
    catch (error) {
        console.error("GET SINGLE CERTIFICATION ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load certificate.",
            error: error instanceof Error ? error.message : String(error),
        });
    }
});
// ======================================================
// PUT - UPDATE CERTIFICATION
// ======================================================
app.put("/api/certifications/:personId", async (req, res) => {
    const client = await db_1.db.connect();
    try {
        const personId = Number(req.params.personId);
        if (!Number.isInteger(personId) || personId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid person ID.",
            });
        }
        const { type, 
        // PERSON
        firstName, middleName, lastName, suffix, age, civilStatus, barangay, address, contactNo, gender, 
        // SOCIAL CASE
        dateOfBirth, birthplace, occupation, educationalAttainment, targetInstitution, medicalCondition, 
        // FAMILY INCOME
        requestedDate, 
        // INTER-AGENCY
        referredTo, clinicalData: clinicalDataValue, reasonForReferral, placeToRefer, servicesNeeded, referralRemarks, 
        // FAMILY
        familyMembers, } = req.body;
        const allowedTypes = [
            "Social Case Study Report",
            "Inter-Agency Referral Form",
            "Certificate of Family Income",
        ];
        if (!allowedTypes.includes(type)) {
            return res.status(400).json({
                success: false,
                message: "Invalid certification type.",
            });
        }
        await client.query("BEGIN");
        // ==================================================
        // UPDATE PERSON DETAILS
        // ==================================================
        const personUpdate = await client.query(`
      UPDATE person_details
      SET
        first_name = $1,
        middle_name = $2,
        last_name = $3,
        suffix = $4,
        age = $5,
        legal_status = $6,
        barangay = $7,
        complete_address = $8,
        phone_number = $9,
        gender = $10
      WHERE id = $11
      RETURNING id
      `, [
            firstName?.trim(),
            middleName?.trim() || null,
            lastName?.trim(),
            suffix?.trim() || null,
            age !== undefined && age !== null && age !== "" ? Number(age) : null,
            civilStatus?.trim(),
            barangay?.trim() || null,
            address?.trim() || null,
            contactNo?.trim() || null,
            gender?.trim() || null,
            personId,
        ]);
        if (personUpdate.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                success: false,
                message: "Person not found.",
            });
        }
        // ==================================================
        // SOCIAL CASE STUDY
        // ==================================================
        if (type === "Social Case Study Report") {
            const existing = await client.query(`
        SELECT id
        FROM cert_socialcase_study
        WHERE person_id = $1
        LIMIT 1
        `, [personId]);
            let socialcaseId;
            if (existing.rows.length === 0) {
                const inserted = await client.query(`
          INSERT INTO cert_socialcase_study (
            person_id,
            birthday,
            birth_place,
            occupation,
            education,
            target_institution,
            medical_condition
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7)
          RETURNING id
          `, [
                    personId,
                    dateOfBirth || null,
                    birthplace?.trim() || null,
                    occupation?.trim() || null,
                    educationalAttainment?.trim() || null,
                    targetInstitution?.trim() || null,
                    medicalCondition?.trim() || null,
                ]);
                socialcaseId = Number(inserted.rows[0].id);
            }
            else {
                socialcaseId = Number(existing.rows[0].id);
                await client.query(`
          UPDATE cert_socialcase_study
          SET
            birthday = $1,
            birth_place = $2,
            occupation = $3,
            education = $4,
            target_institution = $5,
            medical_condition = $6
          WHERE id = $7
          `, [
                    dateOfBirth || null,
                    birthplace?.trim() || null,
                    occupation?.trim() || null,
                    educationalAttainment?.trim() || null,
                    targetInstitution?.trim() || null,
                    medicalCondition?.trim() || null,
                    socialcaseId,
                ]);
            }
            // ==================================================
            // REPLACE FAMILY MEMBERS
            // ==================================================
            await client.query(`
        DELETE FROM socialcase_family
        WHERE cert_socialcase_id = $1
        `, [socialcaseId]);
            if (Array.isArray(familyMembers)) {
                for (const member of familyMembers) {
                    if (!member.name?.trim()) {
                        continue;
                    }
                    await client.query(`
            INSERT INTO socialcase_family (
              cert_socialcase_id,
              full_name,
              age,
              civil_status,
              relationship,
              education,
              occupation,
              income
            )
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
            `, [
                        socialcaseId,
                        member.name.trim(),
                        member.age !== undefined &&
                            member.age !== null &&
                            member.age !== ""
                            ? Number(member.age)
                            : null,
                        member.civilStatus?.trim() || null,
                        member.relationship?.trim() || null,
                        member.educationalAttainment?.trim() || null,
                        member.occupation?.trim() || null,
                        member.income !== undefined &&
                            member.income !== null &&
                            member.income !== ""
                            ? String(member.income).trim()
                            : null,
                    ]);
                }
            }
        }
        // ==================================================
        // INTER-AGENCY REFERRAL
        // ==================================================
        if (type === "Inter-Agency Referral Form") {
            const clinicalData = JSON.stringify({
                referredTo: referredTo || "",
                clinicalData: clinicalDataValue || "",
                reasonForReferral: reasonForReferral || "",
                placeToRefer: placeToRefer || "",
                servicesNeeded: servicesNeeded || "",
                referralRemarks: referralRemarks || "",
            });
            const existing = await client.query(`
        SELECT id
        FROM cert_inter_agency
        WHERE person_id = $1
        LIMIT 1
        `, [personId]);
            if (existing.rows.length === 0) {
                await client.query(`
          INSERT INTO cert_inter_agency (
            person_id,
            clinical_data
          )
          VALUES ($1,$2)
          `, [personId, clinicalData]);
            }
            else {
                await client.query(`
          UPDATE cert_inter_agency
          SET clinical_data = $1
          WHERE person_id = $2
          `, [clinicalData, personId]);
            }
        }
        // ==================================================
        // CERTIFICATE OF FAMILY INCOME
        // ==================================================
        if (type === "Certificate of Family Income") {
            const issuanceDate = requestedDate || new Date().toISOString().slice(0, 10);
            const existing = await client.query(`
        SELECT id
        FROM cert_family_income
        WHERE person_id = $1
        LIMIT 1
        `, [personId]);
            if (existing.rows.length === 0) {
                await client.query(`
          INSERT INTO cert_family_income (
            person_id,
            issuance_date
          )
          VALUES ($1,$2)
          `, [personId, issuanceDate]);
            }
            else {
                await client.query(`
          UPDATE cert_family_income
          SET issuance_date = $1
          WHERE person_id = $2
          `, [issuanceDate, personId]);
            }
        }
        await client.query("COMMIT");
        return res.json({
            success: true,
            message: "Certification updated successfully.",
            personId,
        });
    }
    catch (error) {
        try {
            await client.query("ROLLBACK");
        }
        catch (rollbackError) {
            console.error("ROLLBACK ERROR:", rollbackError);
        }
        console.error("UPDATE CERTIFICATION ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error instanceof Error
                ? error.message
                : "Failed to update certification.",
        });
    }
    finally {
        client.release();
    }
});
// ======================================================
// DELETE - DELETE CERTIFICATION
// ======================================================
app.delete("/api/certifications/:personId", async (req, res) => {
    const client = await db_1.db.connect();
    try {
        const personId = Number(req.params.personId);
        if (!Number.isInteger(personId) || personId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid person ID.",
            });
        }
        await client.query("BEGIN");
        // ==================================================
        // 1. FIND SOCIAL CASE STUDY
        // ==================================================
        const socialCaseResult = await client.query(`
      SELECT id
      FROM cert_socialcase_study
      WHERE person_id = $1
      `, [personId]);
        // ==================================================
        // 2. DELETE FAMILY MEMBERS
        // ==================================================
        for (const row of socialCaseResult.rows) {
            await client.query(`
        DELETE FROM socialcase_family
        WHERE cert_socialcase_id = $1
        `, [row.id]);
        }
        // ==================================================
        // 3. DELETE CERTIFICATION RECORDS
        // ==================================================
        await client.query(`
      DELETE FROM cert_socialcase_study
      WHERE person_id = $1
      `, [personId]);
        await client.query(`
      DELETE FROM cert_inter_agency
      WHERE person_id = $1
      `, [personId]);
        await client.query(`
      DELETE FROM cert_family_income
      WHERE person_id = $1
      `, [personId]);
        // ==================================================
        // 4. DELETE PERSON
        // ==================================================
        const personResult = await client.query(`
      DELETE FROM person_details
      WHERE id = $1
      RETURNING id
      `, [personId]);
        if (personResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                success: false,
                message: "Person/certification not found.",
            });
        }
        // ==================================================
        // 5. COMMIT
        // ==================================================
        await client.query("COMMIT");
        return res.json({
            success: true,
            message: "Certification deleted successfully.",
            personId,
        });
    }
    catch (error) {
        try {
            await client.query("ROLLBACK");
        }
        catch (rollbackError) {
            console.error("ROLLBACK ERROR:", rollbackError);
        }
        console.error("DELETE CERTIFICATION ERROR:", error);
        return res.status(500).json({
            success: false,
            message: error instanceof Error
                ? error.message
                : "Failed to delete certification.",
        });
    }
    finally {
        client.release();
    }
});
// ======================================================
// GET - DASHBOARD STATISTICS
// ======================================================
app.get("/api/dashboard/statistics", async (req, res) => {
    try {
        // ==================================================
        // 1. TOTAL CERTIFICATIONS
        // ==================================================
        const totalResult = await db_1.db.query(`
      SELECT
        (
          SELECT COUNT(*)
          FROM cert_socialcase_study
        )
        +
        (
          SELECT COUNT(*)
          FROM cert_inter_agency
        )
        +
        (
          SELECT COUNT(*)
          FROM cert_family_income
        )
        AS total
    `);
        const totalCertifications = Number(totalResult.rows[0].total || 0);
        // ==================================================
        // 2. CERTIFICATION COUNTS
        // ==================================================
        const certificationResult = await db_1.db.query(`
      SELECT
        (SELECT COUNT(*)
         FROM cert_socialcase_study) AS social_case_study,

        (SELECT COUNT(*)
         FROM cert_inter_agency) AS inter_agency,

        (SELECT COUNT(*)
         FROM cert_family_income) AS family_income
    `);
        const certificationCounts = {
            socialCaseStudy: Number(certificationResult.rows[0].social_case_study || 0),
            interAgency: Number(certificationResult.rows[0].inter_agency || 0),
            familyIncome: Number(certificationResult.rows[0].family_income || 0),
        };
        // ==================================================
        // 3. CERTIFICATIONS BY BARANGAY
        // ==================================================
        const barangayResult = await db_1.db.query(`
      SELECT
        COALESCE(p.barangay, 'Unknown') AS barangay,

        COUNT(DISTINCT sci.id) AS social_case_study,

        COUNT(DISTINCT iar.id) AS inter_agency,

        COUNT(DISTINCT cfi.id) AS family_income

      FROM person_details p

      LEFT JOIN cert_socialcase_study sci
        ON sci.person_id = p.id

      LEFT JOIN cert_inter_agency iar
        ON iar.person_id = p.id

      LEFT JOIN cert_family_income cfi
        ON cfi.person_id = p.id

      WHERE
        sci.id IS NOT NULL
        OR iar.id IS NOT NULL
        OR cfi.id IS NOT NULL

      GROUP BY p.barangay

      ORDER BY p.barangay ASC
    `);
        // ==================================================
        // 4. FORMAT BARANGAY DATA
        // ==================================================
        const barangays = barangayResult.rows.map((row) => {
            const socialCaseStudy = Number(row.social_case_study || 0);
            const interAgency = Number(row.inter_agency || 0);
            const familyIncome = Number(row.family_income || 0);
            return {
                barangay: row.barangay,
                socialCaseStudy,
                interAgency,
                familyIncome,
                total: socialCaseStudy + interAgency + familyIncome,
            };
        });
        // ==================================================
        // 5. RETURN DASHBOARD DATA
        // ==================================================
        return res.json({
            success: true,
            totalCertifications,
            certificationCounts,
            barangays,
        });
    }
    catch (error) {
        console.error("GET DASHBOARD STATISTICS ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load dashboard statistics.",
            error: error instanceof Error ? error.message : String(error),
        });
    }
});
app.put("/api/test-put", (req, res) => {
    console.log("PUT ROUTE WORKING");
    res.json({
        success: true,
        message: "PUT route is working",
    });
});
// ======================================================
// START SERVER
// ======================================================
const PORT = 5000;
app.listen(PORT, async () => {
    console.log(`🚀 Backend running on http://localhost:${PORT}`);
    await (0, db_1.testDatabaseConnection)();
});
