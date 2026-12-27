import type { EventType } from "./shifts";

export const TYPE_LABEL: Record<EventType, string> = {
  start: "Start", break_start: "Begin pauze", break_end: "Einde pauze", stop: "Stop",
};
export const EVENT_TYPES = Object.keys(TYPE_LABEL) as EventType[];
export const STATUS_LABEL = { working: "Aan het werk", break: "In pauze", done: "Afgerond", forgotten: "Niet uitgeklokt" };

export const SOURCE_LABEL = { tag: "tag", app: "knop in de app", admin: "beheer" };

const ERRORS: Record<string, string> = {
  tap_expired: "De tijd is om of deze tik is al gebruikt. Tik de tag opnieuw aan.",
  invalid_action: "Die actie past niet bij je huidige status. Tik de tag opnieuw aan.",
  tag_required: "Tik de tag in de winkel aan om te klokken.",
  unknown_store: "Kies een winkel.",
  reused_link: "Deze link is al gebruikt. Tik de tag in de winkel opnieuw aan.",
  unknown_tag: "Deze tag hoort niet bij jouw winkel.",
  invalid_tag: "Deze link komt niet van een geldige tag.",
  not_configured: "De tags zijn nog niet ingesteld.",
  reason_required: "Geef een reden op.",
  in_the_future: "Het tijdstip ligt in de toekomst.",
  invalid_time: "Dat tijdstip bestaat niet.",
  already_replaced: "Deze registratie is intussen al gecorrigeerd.",
  unknown_event: "Deze registratie bestaat niet meer.",
  employees_required: "Kies een medewerker.",
  duplicate: "Die bestaat al.",
  invalid_input: "Controleer de ingevulde gegevens.",
  invite_expired: "Deze uitnodiging werkt niet meer.",
  email_exists: "Met dit e-mailadres bestaat al een account.",
  weak_password: "Kies een wachtwoord van minstens 8 tekens.",
  wrong_login: "E-mailadres of wachtwoord klopt niet.",
  google_failed: "Verbinden met Google is niet gelukt. Probeer het opnieuw.",
  google_missing: "De koppeling met Google is nog niet ingesteld op de server.",
  own_account: "Je kunt je eigen beheerdersaccount niet uitschakelen.",
};
export const errorText = (code: string | undefined) =>
  code ? ERRORS[code] ?? "Er ging iets mis. Probeer het opnieuw." : null;
/** Database errors carry one of the codes above as message. */
export const errorCode = (message: string) => (message in ERRORS ? message : "unknown");
