// Copyright 2026 AYANWORKS Technology Solutions Private Limited
// SPDX-License-Identifier: Apache-2.0

import { X509Certificate } from "node:crypto";

/** Strip all whitespace so the same certificate always has the same stored form. */
export function normaliseCertificate(data: string): string {
	return data.replace(/\s+/g, "");
}

/**
 * Decode a base64 DER certificate. Returns the normalised data and the expiry date,
 * or null when the data is not a certificate.
 */
export function parseCertificate(data: string): { certificateData: string; expiresAt: Date } | null {
	// accept base64 DER or a PEM block; always store the bare base64 body
	const certificateData = normaliseCertificate(data.replace(/-----(BEGIN|END) CERTIFICATE-----/g, ""));
	if (certificateData.length === 0) return null;
	try {
		const pem = `-----BEGIN CERTIFICATE-----\n${certificateData.match(/.{1,64}/g)?.join("\n")}\n-----END CERTIFICATE-----`;
		const cert = new X509Certificate(pem);
		return { certificateData, expiresAt: new Date(cert.validTo) };
	} catch {
		return null;
	}
}
