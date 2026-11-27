/**
 * Partner registration discriminator (CR-02).
 *
 * Trainer applications are stored in the existing `trainer_applications`
 * collection. A single collection with a `registrationType` discriminator keeps
 * the admin pipeline, status tracking and indexes in one place.
 */
export enum RegistrationType {
  Individual = 'individual',
  Institute = 'institute',
}

export const REGISTRATION_TYPES = Object.values(RegistrationType);

export enum OrganizationSize {
  OneToTen = '1-10',
  ElevenToFifty = '11-50',
  FiftyOneToTwoHundred = '51-200',
  TwoHundredOneToFiveHundred = '201-500',
  FiveHundredPlus = '500+',
}

export const ORGANIZATION_SIZES = Object.values(OrganizationSize);
