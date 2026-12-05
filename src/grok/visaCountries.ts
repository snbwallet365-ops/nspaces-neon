// 180+ countries with the official portal where one is published.
// Countries without a verified portal use a live official-site search, never a guessed URL.
export type VisaCountry = { name: string; check: string | null; apply: string | null }

export const VISA_COUNTRIES: VisaCountry[] = [
{
"name": "Afghanistan",
"check": null,
"apply": null
},
{
"name": "Albania",
"check": "https://e-albania.al/",
"apply": "https://e-albania.al/"
},
{
"name": "Algeria",
"check": null,
"apply": null
},
{
"name": "Andorra",
"check": null,
"apply": null
},
{
"name": "Angola",
"check": null,
"apply": null
},
{
"name": "Antigua and Barbuda",
"check": null,
"apply": null
},
{
"name": "Argentina",
"check": "https://www.cancilleria.gob.ar/en/visas",
"apply": "https://www.cancilleria.gob.ar/en/visas"
},
{
"name": "Armenia",
"check": "https://evisa.mfa.am/",
"apply": "https://evisa.mfa.am/"
},
{
"name": "Australia",
"check": "https://immi.homeaffairs.gov.au/visas/visa-listing",
"apply": "https://online.immi.gov.au/lusc/login"
},
{
"name": "Austria",
"check": "https://www.bmeia.gv.at/en/travel-stay/entering-austria/visa/",
"apply": "https://www.bmeia.gv.at/en/travel-stay/entering-austria/visa/"
},
{
"name": "Azerbaijan",
"check": "https://evisa.gov.az/en/",
"apply": "https://evisa.gov.az/en/"
},
{
"name": "Bahamas",
"check": null,
"apply": null
},
{
"name": "Bahrain",
"check": "https://www.evisa.gov.bh/",
"apply": "https://www.evisa.gov.bh/"
},
{
"name": "Bangladesh",
"check": "https://www.visa.gov.bd/",
"apply": "https://www.visa.gov.bd/"
},
{
"name": "Barbados",
"check": null,
"apply": null
},
{
"name": "Belarus",
"check": null,
"apply": null
},
{
"name": "Belgium",
"check": "https://diplomatie.belgium.be/en/services/visa",
"apply": "https://diplomatie.belgium.be/en/services/visa"
},
{
"name": "Belize",
"check": null,
"apply": null
},
{
"name": "Benin",
"check": null,
"apply": null
},
{
"name": "Bhutan",
"check": "https://www.tourism.gov.bt/",
"apply": "https://www.tourism.gov.bt/"
},
{
"name": "Bolivia",
"check": null,
"apply": null
},
{
"name": "Bosnia and Herzegovina",
"check": null,
"apply": null
},
{
"name": "Botswana",
"check": null,
"apply": null
},
{
"name": "Brazil",
"check": "https://www.gov.br/mre/en/subjects/consular-services/visas",
"apply": "https://formulario-mre.serpro.gov.br/"
},
{
"name": "Brunei",
"check": null,
"apply": null
},
{
"name": "Bulgaria",
"check": "https://www.mfa.bg/en/services-travel/consular-services/visas",
"apply": "https://www.mfa.bg/en/services-travel/consular-services/visas"
},
{
"name": "Burkina Faso",
"check": null,
"apply": null
},
{
"name": "Burundi",
"check": null,
"apply": null
},
{
"name": "Cabo Verde",
"check": null,
"apply": null
},
{
"name": "Cambodia",
"check": "https://www.evisa.gov.kh/",
"apply": "https://www.evisa.gov.kh/"
},
{
"name": "Cameroon",
"check": null,
"apply": null
},
{
"name": "Canada",
"check": "https://www.canada.ca/en/immigration-refugees-citizenship/services/application/check-status.html",
"apply": "https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides.html"
},
{
"name": "Central African Republic",
"check": null,
"apply": null
},
{
"name": "Chad",
"check": null,
"apply": null
},
{
"name": "Chile",
"check": "https://serviciomigraciones.cl/",
"apply": "https://serviciomigraciones.cl/"
},
{
"name": "China",
"check": "https://www.visaforchina.cn/",
"apply": "https://www.visaforchina.cn/"
},
{
"name": "Colombia",
"check": "https://www.cancilleria.gov.co/en/visas",
"apply": "https://www.cancilleria.gov.co/en/visas"
},
{
"name": "Comoros",
"check": null,
"apply": null
},
{
"name": "Congo",
"check": null,
"apply": null
},
{
"name": "Costa Rica",
"check": null,
"apply": null
},
{
"name": "Croatia",
"check": "https://mvep.gov.hr/visas-21716/21716",
"apply": "https://mvep.gov.hr/visas-21716/21716"
},
{
"name": "Cuba",
"check": null,
"apply": null
},
{
"name": "Cyprus",
"check": "https://www.moi.gov.cy/moi/crmd/",
"apply": "https://www.moi.gov.cy/moi/crmd/"
},
{
"name": "Czechia",
"check": "https://www.mzv.cz/jnp/en/information_for_aliens/index.html",
"apply": "https://www.mzv.cz/jnp/en/information_for_aliens/index.html"
},
{
"name": "Denmark",
"check": "https://www.nyidanmark.dk/en-GB",
"apply": "https://www.nyidanmark.dk/en-GB"
},
{
"name": "Djibouti",
"check": null,
"apply": null
},
{
"name": "Dominica",
"check": null,
"apply": null
},
{
"name": "Dominican Republic",
"check": null,
"apply": null
},
{
"name": "Ecuador",
"check": null,
"apply": null
},
{
"name": "Egypt",
"check": "https://visa2egypt.gov.eg/",
"apply": "https://visa2egypt.gov.eg/"
},
{
"name": "El Salvador",
"check": null,
"apply": null
},
{
"name": "Equatorial Guinea",
"check": null,
"apply": null
},
{
"name": "Eritrea",
"check": null,
"apply": null
},
{
"name": "Estonia",
"check": "https://vm.ee/en/visa-information",
"apply": "https://vm.ee/en/visa-information"
},
{
"name": "Eswatini",
"check": null,
"apply": null
},
{
"name": "Ethiopia",
"check": "https://www.evisa.gov.et/",
"apply": "https://www.evisa.gov.et/"
},
{
"name": "Fiji",
"check": "https://www.immigration.gov.fj/",
"apply": "https://www.immigration.gov.fj/"
},
{
"name": "Finland",
"check": "https://migri.fi/en/home",
"apply": "https://migri.fi/en/home"
},
{
"name": "France",
"check": "https://france-visas.gouv.fr/en/",
"apply": "https://france-visas.gouv.fr/en/"
},
{
"name": "Gabon",
"check": null,
"apply": null
},
{
"name": "Gambia",
"check": null,
"apply": null
},
{
"name": "Georgia",
"check": "https://www.geoconsul.gov.ge/en",
"apply": "https://www.geoconsul.gov.ge/en"
},
{
"name": "Germany",
"check": "https://www.auswaertiges-amt.de/en/visa-service",
"apply": "https://videx.diplo.de/"
},
{
"name": "Ghana",
"check": "https://www.gis.gov.gh/",
"apply": "https://www.gis.gov.gh/"
},
{
"name": "Greece",
"check": "https://www.mfa.gr/en/visas/",
"apply": "https://www.mfa.gr/en/visas/"
},
{
"name": "Grenada",
"check": null,
"apply": null
},
{
"name": "Guatemala",
"check": null,
"apply": null
},
{
"name": "Guinea",
"check": null,
"apply": null
},
{
"name": "Guinea-Bissau",
"check": null,
"apply": null
},
{
"name": "Guyana",
"check": null,
"apply": null
},
{
"name": "Haiti",
"check": null,
"apply": null
},
{
"name": "Honduras",
"check": null,
"apply": null
},
{
"name": "Hungary",
"check": "https://konzinfo.mfa.gov.hu/en",
"apply": "https://konzinfo.mfa.gov.hu/en"
},
{
"name": "Iceland",
"check": "https://utl.is/en/",
"apply": "https://utl.is/en/"
},
{
"name": "India",
"check": "https://indianvisaonline.gov.in/evisa/tvoa.html",
"apply": "https://indianvisaonline.gov.in/evisa/tvoa.html"
},
{
"name": "Indonesia",
"check": "https://evisa.imigrasi.go.id/",
"apply": "https://evisa.imigrasi.go.id/"
},
{
"name": "Iran",
"check": null,
"apply": null
},
{
"name": "Iraq",
"check": null,
"apply": null
},
{
"name": "Ireland",
"check": "https://www.irishimmigration.ie/",
"apply": "https://www.irishimmigration.ie/"
},
{
"name": "Israel",
"check": "https://www.gov.il/en/departments/general/visa",
"apply": "https://www.gov.il/en/departments/general/visa"
},
{
"name": "Italy",
"check": "https://vistoperitalia.esteri.it/",
"apply": "https://vistoperitalia.esteri.it/"
},
{
"name": "Ivory Coast",
"check": null,
"apply": null
},
{
"name": "Jamaica",
"check": null,
"apply": null
},
{
"name": "Japan",
"check": "https://www.mofa.go.jp/j_info/visit/visa/index.html",
"apply": "https://www.mofa.go.jp/j_info/visit/visa/index.html"
},
{
"name": "Jordan",
"check": "https://www.moi.gov.jo/EN/",
"apply": "https://www.moi.gov.jo/EN/"
},
{
"name": "Kazakhstan",
"check": "https://www.vmp.gov.kz/",
"apply": "https://www.vmp.gov.kz/"
},
{
"name": "Kenya",
"check": "https://www.etakenya.go.ke/en",
"apply": "https://www.etakenya.go.ke/en"
},
{
"name": "Kiribati",
"check": null,
"apply": null
},
{
"name": "Kuwait",
"check": "https://evisa.moi.gov.kw/",
"apply": "https://evisa.moi.gov.kw/"
},
{
"name": "Kyrgyzstan",
"check": "https://evisa.e-gov.kg/",
"apply": "https://evisa.e-gov.kg/"
},
{
"name": "Laos",
"check": "https://laoevisa.gov.la/",
"apply": "https://laoevisa.gov.la/"
},
{
"name": "Latvia",
"check": "https://www.mfa.gov.lv/en/visa",
"apply": "https://www.mfa.gov.lv/en/visa"
},
{
"name": "Lebanon",
"check": "https://www.general-security.gov.lb/en",
"apply": "https://www.general-security.gov.lb/en"
},
{
"name": "Lesotho",
"check": null,
"apply": null
},
{
"name": "Liberia",
"check": null,
"apply": null
},
{
"name": "Libya",
"check": null,
"apply": null
},
{
"name": "Liechtenstein",
"check": null,
"apply": null
},
{
"name": "Lithuania",
"check": "https://urm.lt/en/consular-information/visas/",
"apply": "https://urm.lt/en/consular-information/visas/"
},
{
"name": "Luxembourg",
"check": "https://guichet.public.lu/en/citoyens/immigration.html",
"apply": "https://guichet.public.lu/en/citoyens/immigration.html"
},
{
"name": "Madagascar",
"check": null,
"apply": null
},
{
"name": "Malawi",
"check": null,
"apply": null
},
{
"name": "Malaysia",
"check": "https://malaysiavisa.imi.gov.my/evisa/evisa.jsp",
"apply": "https://malaysiavisa.imi.gov.my/evisa/evisa.jsp"
},
{
"name": "Maldives",
"check": "https://imuga.immigration.gov.mv/traveller/declaration/verify",
"apply": "https://imuga.immigration.gov.mv/traveller/declaration"
},
{
"name": "Mali",
"check": null,
"apply": null
},
{
"name": "Malta",
"check": "https://www.foreign.gov.mt/visas/",
"apply": "https://www.foreign.gov.mt/visas/"
},
{
"name": "Marshall Islands",
"check": null,
"apply": null
},
{
"name": "Mauritania",
"check": null,
"apply": null
},
{
"name": "Mauritius",
"check": "https://passport.govmu.org/",
"apply": "https://passport.govmu.org/"
},
{
"name": "Mexico",
"check": "https://www.gob.mx/inm",
"apply": "https://www.gob.mx/inm"
},
{
"name": "Micronesia",
"check": null,
"apply": null
},
{
"name": "Moldova",
"check": "https://evisa.gov.md/",
"apply": "https://evisa.gov.md/"
},
{
"name": "Monaco",
"check": null,
"apply": null
},
{
"name": "Mongolia",
"check": "https://evisa.mn/",
"apply": "https://evisa.mn/"
},
{
"name": "Montenegro",
"check": "https://www.gov.me/en/mfa",
"apply": "https://www.gov.me/en/mfa"
},
{
"name": "Morocco",
"check": "https://www.consulat.ma/en",
"apply": "https://www.consulat.ma/en"
},
{
"name": "Mozambique",
"check": null,
"apply": null
},
{
"name": "Myanmar",
"check": "https://evisa.moip.gov.mm/",
"apply": "https://evisa.moip.gov.mm/"
},
{
"name": "Namibia",
"check": null,
"apply": null
},
{
"name": "Nauru",
"check": null,
"apply": null
},
{
"name": "Nepal",
"check": "https://nepaliport.immigration.gov.np/",
"apply": "https://nepaliport.immigration.gov.np/"
},
{
"name": "Netherlands",
"check": "https://www.netherlandsworldwide.nl/visa-the-netherlands",
"apply": "https://www.netherlandsworldwide.nl/visa-the-netherlands"
},
{
"name": "New Zealand",
"check": "https://www.immigration.govt.nz/",
"apply": "https://www.immigration.govt.nz/"
},
{
"name": "Nicaragua",
"check": null,
"apply": null
},
{
"name": "Niger",
"check": null,
"apply": null
},
{
"name": "Nigeria",
"check": "https://immigration.gov.ng/",
"apply": "https://immigration.gov.ng/"
},
{
"name": "North Korea",
"check": null,
"apply": null
},
{
"name": "North Macedonia",
"check": null,
"apply": null
},
{
"name": "Norway",
"check": "https://www.udi.no/en/",
"apply": "https://www.udi.no/en/"
},
{
"name": "Oman",
"check": "https://evisa.rop.gov.om/",
"apply": "https://evisa.rop.gov.om/"
},
{
"name": "Pakistan",
"check": "https://visa.nadra.gov.pk/",
"apply": "https://visa.nadra.gov.pk/"
},
{
"name": "Palau",
"check": null,
"apply": null
},
{
"name": "Panama",
"check": null,
"apply": null
},
{
"name": "Papua New Guinea",
"check": null,
"apply": null
},
{
"name": "Paraguay",
"check": null,
"apply": null
},
{
"name": "Peru",
"check": "https://www.gob.pe/migraciones",
"apply": "https://www.gob.pe/migraciones"
},
{
"name": "Philippines",
"check": "https://evisa.gov.ph/",
"apply": "https://evisa.gov.ph/"
},
{
"name": "Poland",
"check": "https://www.gov.pl/web/diplomacy/visas",
"apply": "https://www.gov.pl/web/diplomacy/visas"
},
{
"name": "Portugal",
"check": "https://vistos.mne.gov.pt/en/",
"apply": "https://vistos.mne.gov.pt/en/"
},
{
"name": "Qatar",
"check": "https://www.hayya.qa/",
"apply": "https://www.hayya.qa/"
},
{
"name": "Romania",
"check": "https://evisa.mae.ro/",
"apply": "https://evisa.mae.ro/"
},
{
"name": "Russia",
"check": null,
"apply": null
},
{
"name": "Rwanda",
"check": "https://www.migration.gov.rw/",
"apply": "https://www.migration.gov.rw/"
},
{
"name": "Saint Kitts and Nevis",
"check": null,
"apply": null
},
{
"name": "Saint Lucia",
"check": null,
"apply": null
},
{
"name": "Saint Vincent and the Grenadines",
"check": null,
"apply": null
},
{
"name": "Samoa",
"check": null,
"apply": null
},
{
"name": "San Marino",
"check": null,
"apply": null
},
{
"name": "Sao Tome and Principe",
"check": null,
"apply": null
},
{
"name": "Saudi Arabia",
"check": "https://visa.mofa.gov.sa/",
"apply": "https://visa.mofa.gov.sa/"
},
{
"name": "Senegal",
"check": null,
"apply": null
},
{
"name": "Serbia",
"check": "https://evisa.mfa.gov.rs/",
"apply": "https://evisa.mfa.gov.rs/"
},
{
"name": "Seychelles",
"check": "https://seychelles.govtas.com/",
"apply": "https://seychelles.govtas.com/"
},
{
"name": "Sierra Leone",
"check": null,
"apply": null
},
{
"name": "Singapore",
"check": "https://eservices.ica.gov.sg/esvclandingpage/save",
"apply": "https://eservices.ica.gov.sg/esvclandingpage/save"
},
{
"name": "Slovakia",
"check": "https://www.mzv.sk/en/web/en/services/consular-information",
"apply": "https://www.mzv.sk/en/web/en/services/consular-information"
},
{
"name": "Slovenia",
"check": "https://www.gov.si/en/topics/visa/",
"apply": "https://www.gov.si/en/topics/visa/"
},
{
"name": "Solomon Islands",
"check": null,
"apply": null
},
{
"name": "Somalia",
"check": null,
"apply": null
},
{
"name": "South Africa",
"check": "https://www.dha.gov.za/index.php/immigration-services",
"apply": "https://www.dha.gov.za/index.php/immigration-services"
},
{
"name": "South Korea",
"check": "https://www.visa.go.kr/",
"apply": "https://www.visa.go.kr/"
},
{
"name": "South Sudan",
"check": null,
"apply": null
},
{
"name": "Spain",
"check": "https://www.exteriores.gob.es/en/ServiciosAlCiudadano/Paginas/Visados.aspx",
"apply": "https://www.exteriores.gob.es/en/ServiciosAlCiudadano/Paginas/Visados.aspx"
},
{
"name": "Sri Lanka",
"check": "https://www.srilankaevisa.lk/",
"apply": "https://www.srilankaevisa.lk/"
},
{
"name": "Sudan",
"check": null,
"apply": null
},
{
"name": "Suriname",
"check": null,
"apply": null
},
{
"name": "Sweden",
"check": "https://www.migrationsverket.se/English/Private-individuals.html",
"apply": "https://www.migrationsverket.se/English/Private-individuals.html"
},
{
"name": "Switzerland",
"check": "https://www.eda.admin.ch/eda/en/fdfa/visa.html",
"apply": "https://www.eda.admin.ch/eda/en/fdfa/visa.html"
},
{
"name": "Syria",
"check": null,
"apply": null
},
{
"name": "Taiwan",
"check": "https://www.boca.gov.tw/en/",
"apply": "https://www.boca.gov.tw/en/"
},
{
"name": "Tajikistan",
"check": "https://www.evisa.tj/",
"apply": "https://www.evisa.tj/"
},
{
"name": "Tanzania",
"check": "https://visa.immigration.go.tz/",
"apply": "https://visa.immigration.go.tz/"
},
{
"name": "Thailand",
"check": "https://www.thaievisa.go.th/",
"apply": "https://www.thaievisa.go.th/"
},
{
"name": "Timor-Leste",
"check": null,
"apply": null
},
{
"name": "Togo",
"check": null,
"apply": null
},
{
"name": "Tonga",
"check": null,
"apply": null
},
{
"name": "Trinidad and Tobago",
"check": null,
"apply": null
},
{
"name": "Tunisia",
"check": "https://www.diplomatie.gov.tn/",
"apply": "https://www.diplomatie.gov.tn/"
},
{
"name": "Turkey",
"check": "https://www.evisa.gov.tr/en/",
"apply": "https://www.evisa.gov.tr/en/"
},
{
"name": "Turkmenistan",
"check": null,
"apply": null
},
{
"name": "Tuvalu",
"check": null,
"apply": null
},
{
"name": "Uganda",
"check": "https://visas.immigration.go.ug/",
"apply": "https://visas.immigration.go.ug/"
},
{
"name": "Ukraine",
"check": null,
"apply": null
},
{
"name": "United Arab Emirates",
"check": "https://icp.gov.ae/en/services/",
"apply": "https://icp.gov.ae/en/services/"
},
{
"name": "United Kingdom",
"check": "https://www.gov.uk/check-uk-visa",
"apply": "https://visas-immigration.service.gov.uk/"
},
{
"name": "United States",
"check": "https://ceac.state.gov/genniv/",
"apply": "https://ceac.state.gov/genniv/"
},
{
"name": "Uruguay",
"check": null,
"apply": null
},
{
"name": "Uzbekistan",
"check": "https://e-visa.gov.uz/",
"apply": "https://e-visa.gov.uz/"
},
{
"name": "Vanuatu",
"check": null,
"apply": null
},
{
"name": "Vatican City",
"check": null,
"apply": null
},
{
"name": "Venezuela",
"check": null,
"apply": null
},
{
"name": "Vietnam",
"check": "https://evisa.gov.vn/",
"apply": "https://evisa.gov.vn/"
},
{
"name": "Yemen",
"check": null,
"apply": null
},
{
"name": "Zambia",
"check": "https://eservices.zambiaimmigration.gov.zm/",
"apply": "https://eservices.zambiaimmigration.gov.zm/"
},
{
"name": "Zimbabwe",
"check": null,
"apply": null
}
]

export const searchUrl = (country: string, mode: "check" | "apply" = "check") =>
  `https://www.google.com/search?q=${encodeURIComponent(country + (mode === "apply" ? " official visa application portal" : " official visa status check portal"))}`

export const portalFor = (country: string, mode: "check" | "apply" = "check") => {
  const c = VISA_COUNTRIES.find((x) => x.name.toLowerCase() === country.toLowerCase())
  return (mode === "apply" ? c?.apply : c?.check) || searchUrl(country, mode)
}
