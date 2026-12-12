/** A country the phone prefix can switch between (the reference reads this from KYC). */
export interface DialCountry {
  code: string;
  name: string;
  dialCode: string;
}
