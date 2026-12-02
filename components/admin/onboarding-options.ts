export const nigerianStates = ["Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Federal Capital Territory", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"]
export const saudiRegions = ["Riyadh", "Makkah", "Madinah", "Eastern Province", "Asir", "Al Bahah", "Al Jawf", "Al Qassim", "Hail", "Jazan", "Najran", "Northern Borders", "Tabuk"]
export const businessTypes = [
  { value: "business-name", label: "Business Name" },
  { value: "limited-liability-company", label: "Limited Liability Company" },
  { value: "incorporated-trustees", label: "Incorporated Trustees" },
  { value: "limited-liability-partnership", label: "Limited Liability Partnership" },
  { value: "limited-partnership", label: "Limited Partnership" },
]
export const documentTypes = [
  { value: "cac", label: "Business registration (CAC / CR)" },
  { value: "license", label: "Licence" }, { value: "insurance", label: "Insurance" },
  { value: "id_card", label: "Identity document" }, { value: "other", label: "Other" },
]
export const guideExpertiseOptions = ["Mutawwif (Religious Guide)", "Historical Makkah Ziyarah", "Historical Madinah Ziyarah",
  "Tour Leader (Logistics)", "Shopping & Markets", "Culinary & Food Tours", "Museums & Exhibitions", "VIP & Executive Services"]
export const optionsFor = (values: readonly string[]) => values.map((value) => ({ value, label: value }))
