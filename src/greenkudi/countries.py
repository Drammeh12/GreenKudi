"""Country names differ between the World Bank and the IMF ("Congo, Dem. Rep." vs
"Congo, Democratic Republic of the"). Everything is joined on ISO 3166 alpha-3 codes.

The IMF file carries the codes in its series codes; other sources are matched to it
by a normalised name, with a short list of manual exceptions.
"""
from __future__ import annotations

import re
import unicodedata

import pandas as pd

# Names that do not normalise to the same text in every source.
MANUAL = {
    "congo dem": "COD", "congo democratic of the": "COD", "congo": "COG",
    "cote d ivoire": "CIV", "egypt arab": "EGY", "czechia": "CZE", "czech": "CZE",
    "eswatini": "SWZ", "hong kong sar china": "HKG", "korea": "KOR", "kosovo": "KOS",
    "lao pdr": "LAO", "lao s democratic": "LAO", "macedonia": "MKD", "north macedonia": "MKD",
    "netherlands": "NLD", "taiwan china": "TWN", "tanzania": "TZA", "tanzania united": "TZA",
    "turkiye": "TUR", "venezuela": "VEN", "venezuela rb": "VEN", "viet nam": "VNM", "vietnam": "VNM",
    "yemen": "YEM", "micronesia fed sts": "FSM", "micronesia federated states of": "FSM",
    "sao tome and principe": "STP", "federal of somalia": "SOM", "somalia": "SOM",
    "iran islamic": "IRN", "west bank and gaza": "PSE", "gambia": "GMB", "bahamas": "BHS",
    "guyana cr": "GUY", "kyrgyz": "KGZ", "slovak": "SVK", "russian federation": "RUS",
    "bosnia and herzegovina": "BIH", "bosnia and": "BIH", "ethiopia": "ETH", "china": "CHN",
    "south sudan": "SSD", "timor leste": "TLS", "turkmenistan": "TKM", "eritrea": "ERI",
    "equatorial guinea": "GNQ", "afghanistan": "AFG", "comoros": "COM", "belarus": "BLR",
    "kazakhstan": "KAZ", "tajikistan": "TJK", "uzbekistan": "UZB", "azerbaijan": "AZE",
    "armenia": "ARM", "bahrain": "BHR", "croatia": "HRV", "estonia": "EST", "latvia": "LVA",
    "lithuania": "LTU", "slovenia": "SVN", "poland": "POL", "serbia": "SRB", "moldova": "MDA",
    "mauritania": "MRT", "mozambique": "MOZ", "madagascar": "MDG", "lesotho": "LSO", "fiji": "FJI",
}

# Sub-Saharan Africa (World Bank region), for the Africa views on the dashboard.
SSA = set("""AGO BEN BWA BFA BDI CPV CMR CAF TCD COM COD COG CIV GNQ ERI SWZ ETH GAB GMB GHA GIN GNB
KEN LSO LBR MDG MWI MLI MRT MUS MOZ NAM NER NGA RWA STP SEN SYC SLE SOM ZAF SSD SDN TZA TGO UGA ZMB ZWE""".split())

FOCUS = ["NGA", "KEN", "GHA", "ZAF", "ZMB"]


def norm(name: str) -> str:
    s = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\(.*?\)", " ", s)
    for w in [", republic of", ", the", "kingdom of", "people's republic of", "democratic republic of",
              "federal republic of", "rep.", "r.b.", "republic", "the ", "people's", "united republic of",
              "islamic republic of", "arab republic of"]:
        s = s.replace(w, " ")
    s = re.sub(r"[^a-z ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


class CountryCodes:
    """Maps any source's country name to an ISO3 code, using the IMF file as the reference."""

    def __init__(self, fas: pd.DataFrame):
        ref = fas[["COUNTRY", "SERIES_CODE"]].drop_duplicates("COUNTRY")
        self.by_norm = {norm(c): s.split(".")[0] for c, s in zip(ref.COUNTRY, ref.SERIES_CODE)}
        self.name_of = {s.split(".")[0]: c for c, s in zip(ref.COUNTRY, ref.SERIES_CODE)}

    def iso(self, name: str) -> str | None:
        n = norm(name)
        if n in MANUAL:
            return MANUAL[n]
        if n in self.by_norm:
            return self.by_norm[n]
        for k, v in MANUAL.items():  # "Congo, Dem. Rep." -> "congo dem"
            if n.startswith(k):
                return v
        return None
