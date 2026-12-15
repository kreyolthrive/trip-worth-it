/**
 * Pure integer-cents accounting for approved Stripe Connect destination charges.
 * A financial agreement must be approved and captured in the transaction snapshot
 * before this function is used. This module does not create charges or payouts.
 */
export type ApprovedCommissionAgreement = {
 grossCents:number;
 commissionBps:number;
 currency:"usd";
 agreementVersion:string;
 agreementAcceptedAt:string;
 connectedAccountId:string;
};
export type CommissionBreakdown={grossCents:number;platformCommissionCents:number;merchantPreProcessingCents:number;currency:"usd"};
export function calculateConnectCommission(agreement:ApprovedCommissionAgreement):CommissionBreakdown {
 const {grossCents,commissionBps,currency,agreementVersion,agreementAcceptedAt,connectedAccountId}=agreement;
 if(!Number.isSafeInteger(grossCents)||grossCents<=0)throw Error("Positive integer gross amount is required");
 if(!Number.isSafeInteger(commissionBps)||commissionBps<0||commissionBps>10000)throw Error("Invalid approved commission basis points");
 if(currency!=="usd")throw Error("Unsupported currency");
 if(!agreementVersion.trim()||!agreementAcceptedAt.trim()||!Number.isFinite(Date.parse(agreementAcceptedAt)))throw Error("An accepted agreement is required");
 if(!/^acct_[A-Za-z0-9]+$/.test(connectedAccountId))throw Error("A connected account is required");
 // Avoid floating-point math and unsafe multiplication for large amounts.
 const platformCommissionCents=Number((BigInt(grossCents)*BigInt(commissionBps)+BigInt(5000))/BigInt(10000));
 return {grossCents,platformCommissionCents,merchantPreProcessingCents:grossCents-platformCommissionCents,currency};
}
export function refundCommissionReversal(commissionCents:number,grossCents:number,refundedCents:number):number {
 if(![commissionCents,grossCents,refundedCents].every(Number.isSafeInteger)
 || grossCents<=0||refundedCents<0||refundedCents>grossCents||commissionCents<0||commissionCents>grossCents)
 throw Error("Invalid refund");
 return Number((BigInt(commissionCents)*BigInt(refundedCents)+BigInt(grossCents)/BigInt(2))/BigInt(grossCents));
}
