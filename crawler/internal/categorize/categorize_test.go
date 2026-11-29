package categorize

import "testing"

func TestClassify(t *testing.T) {
	cases := []struct {
		crumbs     []string
		hint, url  string
		name, want string
	}{
		{[]string{"Home", "RC Auto's", "Arrma"}, "", "", "ARRMA TALION 6S", "rc-autos"},
		{nil, "Electro auto's/Truck/Arrma RC/Aanbiedingen", "", "Arrma Big Rock", "rc-autos"},
		{[]string{"Wetronic Modelbouw", "Elektronica", "Zenders", "Zender Toebehoren", "Onderdelen per Merk"}, "", "", "Jeti Duplex TU2", "zenders"},
		{nil, "", "https://www.toprc.nl/onderdelen-en-toebehoren/accus-en-laders/lipo-accus/2s/", "x", "accus-laders"},
		{nil, "", "https://www.toprc.nl/onderdelen-en-toebehoren/auto-banden-en-velgen/1-op-10-crawler/", "x", "onderdelen"},
		{nil, "", "", "DJI Mini 4 Pro drone RTF met extra accu", "drones"},
		{nil, "", "", "E-flite P-47 Razorback PNP", "vliegtuigen"},
		{nil, "", "", "Huina 1/14 graafmachine 22 kanaals", "werkvoertuigen"},
		{nil, "", "", "Futaba T10J zender met R3008SB ontvanger", "zenders"},
		{nil, "", "", "Pro Boat Blackjack 24 catamaran RTR boat", "boten"},
		{nil, "Accessoires | RC | Remote controllers", "", "DJI RC 2", "zenders"},
		{nil, "Onderdelen | Accu | Drones", "", "DJI Mini 4 Pro Intelligent Flight Battery", "accus-laders"},
		{nil, "Drones | Camera | Luchtfotografie", "", "DJI Neo", "drones"},
		{[]string{"R/C", "Tamiya", "Tamiya R/C Monster Trucks"}, "", "", "Tamiya Lunch Box Black Edition", "rc-autos"},
		{[]string{"R/C", "Tamiya", "Tamiya R/C Buggy's"}, "", "", "Tamiya Subaru Brat", "rc-autos"},
		{[]string{"R/C", "Tamiya", "Tamiya R/C Trucks"}, "", "", "Tamiya Scania R470", "werkvoertuigen"},
		{[]string{"1/10 Touring Car Bodies"}, "", "", "BittyDesign Ahura 1/10 GT 190mm", "onderdelen"},
		{[]string{"Motors & Speed Controllers", "Speed Controllers"}, "", "", "Hobbywing XR10 Pro", "elektronica"},
		{[]string{"Opladers"}, "", "", "SkyRC G630", "accus-laders"},
		{[]string{"Color Spray TS"}, "", "", "Tamiya TS-11 Maroon 100ml", "gereedschap"},
		{[]string{"XRAY Hardware pin-screws-O-rings"}, "", "", "XRAY Pin 2x10", "onderdelen"},
		{[]string{"Pinions 48DP"}, "", "", "Arrowmax 48DP 21T", "onderdelen"},
		{[]string{"Pièces détachées", "Traxxas", "Rustler – 4×2 – 1/10"}, "", "", "Triangle avant Rustler", "onderdelen"},
		{[]string{"Hélicoptères"}, "", "", "Goosky S2 BNF", "helicopters"},
		{[]string{"Moteurs Variateurs", "Variateurs"}, "", "", "Hobbywing Xerun XR10", "elektronica"},
		{[]string{"Voiture RC tout-terrain"}, "", "", "MINI MAXX BL-2S USB AVEC ACCUS / CHARGEUR USB noir", "rc-autos"},
		{[]string{"Chargeurs"}, "fpv", "", "ISDT 608AC", "accus-laders"},
		{[]string{"Hélices"}, "fpv", "", "HQProp 5x4.3x3 (2CW+2CCW)", "onderdelen"},
		{[]string{"Drones prêts à voler"}, "fpv", "", "DFR Nazgul5 V3 6S", "drones"},
		{[]string{"Serpent"}, "", "", "Serpent pignon 17T module 0,6", "onderdelen"},
		{nil, "Planeurs", "", "Kavan Alfa 1,5m", "vliegtuigen"},
		{nil, "", "", "Bateau Pro Boat Recoil 2 26 brushless RTR", "boten"},
		{[]string{"Coches RC", "Crawlers"}, "", "", "Axial SCX24 Jeep Wrangler RTR", "rc-autos"},
		{[]string{"Recambios", "Traxxas"}, "", "", "Traxxas trapecio delantero", "onderdelen"},
		{[]string{"Baterías"}, "", "", "Gens Ace 5000mAh 2S", "accus-laders"},
		{[]string{"Aeromodelismo", "Aviones"}, "", "", "E-flite Timber X BNF", "vliegtuigen"},
		{[]string{"Elicotteri"}, "", "", "Goosky S1 BNF", "helicopters"},
		{[]string{"Ricambi"}, "", "", "Kyosho braccetto anteriore", "onderdelen"},
		{[]string{"Radiocomandi"}, "", "", "Futaba 4PM Plus", "zenders"},
		{[]string{"Barcos"}, "", "", "Pro Boat Blackjack 24", "boten"},
		{nil, "", "", "Carro de combate Heng Long Tiger I 1/16", "tanks"},
		{[]string{"Peças", "Carroçarias"}, "", "", "Killerbody Toyota Hilux", "onderdelen"},
		{nil, "", "", "Iets compleet onbekends", "overig"},
		// Onderdelen in de categorie van het voertuig: de naam wint.
		{[]string{"Connecteurs"}, "fpv", "", "XT90H Male Connector", "elektronica"},
		{nil, "RC Cars | Crawler | PitBull", "", "PBX A/T Hardcore 2.2 Scale Reifen Alien Kompound", "onderdelen"},
		{nil, "RC Cars | Elektro | Spektrum", "", "SPEKTRUM Firma 30A Brushless Smart ESC / 4500Kv Motor", "elektronica"},
		{nil, "Schiffsmodelle | robbe Ro-Marin", "", "Manschette (VE2)", "onderdelen"},
		{[]string{"RC Auto's", "Crawlers"}, "", "", "Crawler 1/10 4WD met accu en lader", "rc-autos"},
		{[]string{"RC Auto's"}, "", "", "Traxxas Slash 2WD RTR met LED-verlichting", "rc-autos"},
		{nil, "RC Flugzeuge | Flugzeug Modelle", "", "Robbe ASW 15B KIT aus EPO ohne Elektronik Elektrosegelflugmodell", "vliegtuigen"},
		{nil, "RC Flugzeuge | Flugzeug Modelle", "", "Robbe Slider Q 4-Klappen Segelflugmodell, Sperrholz/Balsa-Holzbausatz", "vliegtuigen"},
		{nil, "Fahrzeuge Boote | Bootsantriebe Zubehoer", "", "PROBOAT Trimmklappen-Satz: Impuls 32", "onderdelen"},
	}
	for _, c := range cases {
		if got := Classify(c.crumbs, c.hint, c.url, c.name); got != c.want {
			t.Errorf("Classify(%v, %q, %q, %q) = %q, want %q", c.crumbs, c.hint, c.url, c.name, got, c.want)
		}
	}
}

func TestClassifyNames(t *testing.T) {
	cases := map[string]string{
		"BlackZon Smyter MT Turbo 1/12 4WD 3S Brushless Elektrische Monstertruck met accu en lader": "rc-autos",
		"Flysky Noble NB4-Pro+ met 2 Ontvangers":                                                    "zenders",
		"ARRMA 1/7 Fireteam 6S 4WD BLX Speed Assault Vehicle RTR":                                   "rc-autos",
		"Tamiya RC Mercedes-Benz Arocs 4151 8×4 1/14 Tipper Truck":                                  "werkvoertuigen",
		"Traxxas banden voor Maxx monster truck":                                                    "onderdelen",
	}
	for name, want := range cases {
		if got := Classify(nil, "", "", name); got != want {
			t.Errorf("Classify(%q) = %q, want %q", name, got, want)
		}
	}
}

// Duitse shops (Hoellein, Berlinski, MG-Modellbau, Hacker) gebruiken Duitse categorieën.
func TestClassifyGerman(t *testing.T) {
	cases := []struct {
		crumbs     []string
		hint, name string
		want       string
	}{
		{[]string{"Regler", "Flug"}, "RC Elektronik und Akkus | Regler | Flug", "AVICON 20A S-BEC Brushless Regler", "elektronica"},
		{[]string{"Fernsteuerungen", "Zubehör", "Jeti Zubehör"}, "", "Jeti USB-Adapter", "zenders"},
		{[]string{"Elektromotoren", "Hacker Außenläufer", "Hacker A20"}, "", "A20-26 M EVO kv1130", "elektronica"},
		{nil, " | carbon | klappluftschrauben", "CFK Klappluftschraube RFM 16,0x8,0", "onderdelen"},
		{nil, " | akkus", "SLS LiPo Akku XTRON 1S/350mAh", "accus-laders"},
		{[]string{"RC Flugzeuge und Zubehör", "Segelflugzeuge"}, "", "Multiplex Heron RR", "vliegtuigen"},
		{[]string{"RC Schiffe und Zubehör", "Rennboote"}, "", "Pro Boat Recoil 2", "boten"},
		{[]string{"Traxxas", "Aandrijving & transmissie", "Tandwielen / pinions / spur gears"}, "", "Traxxas TRX6790X Gear adapters", "onderdelen"},
		{nil, "Tuning- & Teile | Panzer", "Tamiya Kettenglieder Leopard 2A6", "onderdelen"},
		{nil, "RC-Trucks | Panzer", "Tamiya 56020 Panzer Leopard 2A6 Full Option 1:16 Bausatz", "tanks"},
		{nil, "RC-Elektronik | Akkus", "Carson LiFe Akku 6,6V 1600mAh", "accus-laders"},
		{nil, "trucks | rc opleggers", "Tamiya Trailer 3-assig", "werkvoertuigen"},
		{nil, "bouwmachines", "Huina 1592 kiepwagen", "werkvoertuigen"},
		{nil, "rc auto s | traxxas", "TRAXXAS Rustler 4x4 rood RTR met accu + LED-verlichting", "rc-autos"},
		{nil, "Helicopters | E-FLITE | E-Flite Blade 180 CFX", "BLADE Trio 180 CFX BNF Basic", "helicopters"},
		{nil, "Helicopters | SAB GOBLIN | Goblin RAW 420 | Repuestos Competition", "Steel Main Shaft", "onderdelen"},
		{nil, "Main Blades | SAB Blackline", "SAB 600mm Blackline", "onderdelen"},
		{nil, "Electronics | Transmitters | Futaba", "Futaba T16IZ", "zenders"},
		{nil, "RC Planes | E-FLITE", "E-flite Timber X 1.2m", "vliegtuigen"},
		{nil, "LiHV", "CNHL Lightning LiHV 3200mAh 15,2V 4S 120C HV Lipo-accu met XT60-stekker", "accus-laders"},
		{nil, "Zubehör | Dämpferöl", "Koswork Silicone Fluid (22.5WT | 350cst | 70ml)", "onderdelen"},
		{nil, "Beschlagteile modern | Reling | rund gedreht", "Relingstütze 2 Durchzüge 20mm", "onderdelen"},
		{nil, "Schiffsmodelle | Arbeitsschiffe", "Hafenschlepper Bugsier 3 Baukasten", "boten"},
		{nil, "Element RC | Element RC Crawler Baukästen", "Element RC Enduro Trail Truck Cattleman Kit", "rc-autos"},
	}
	for _, c := range cases {
		if got := Classify(c.crumbs, c.hint, "", c.name); got != c.want {
			t.Errorf("Classify(%v, %q, %q) = %q, want %q", c.crumbs, c.hint, c.name, got, c.want)
		}
	}
}

func TestClassifyRejectsNonRCVehicleListings(t *testing.T) {
	cases := []struct {
		breadcrumbs []string
		hint        string
		name        string
		want        string
	}{
		{[]string{"Flugzeuge"}, "", "GELI Focke Wulf FW 190 kartonnen model", "overig"},
		{[]string{"Vliegtuigen"}, "", "GELI PANAVIA TORNADO DOOS MODEL", "overig"},
		{[]string{"RC Flugzeuge"}, "", "Train rentrant EMA 9801A + FREIN planeur", "onderdelen"},
		{[]string{"Flugzeuge"}, "", "Onbekend object 123", "overig"},
		{[]string{"RC Flugzeuge"}, "", "E-flite Timber X 1.2m", "vliegtuigen"},
		{nil, "Planeurs", "Kavan Alfa 1,5m", "vliegtuigen"},
	}
	for _, c := range cases {
		if got := Classify(c.breadcrumbs, c.hint, "", c.name); got != c.want {
			t.Errorf("Classify(%v, %q, %q) = %q, want %q", c.breadcrumbs, c.hint, c.name, got, c.want)
		}
	}
}
