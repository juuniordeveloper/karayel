// Dil katmanı: oyunun kaynağı Türkçedir; İngilizce, ekrana yazılan metni yerinde çevirir.
const EN = {
  // Menü ve ayarlar
  'Işık sönmesin.': 'Keep the light burning.', 'Kulaklıkla, karanlıkta oynayın. Korku ve ani sesler içerir.': 'Play in the dark, with headphones. Contains horror and sudden sounds.',
  'Devam et': 'Continue', 'Yeni oyun': 'New game', 'Sonsuz gece': 'Endless night', 'Atölye': 'Workshop', 'Başarımlar': 'Achievements', 'Ayarlar': 'Settings', 'Kontroller': 'Controls', 'Geri dön': 'Back', 'Kapat': 'Close',
  'Görüntü kalitesi': 'Graphics quality', 'Düşük': 'Low', 'Orta': 'Medium', 'Yüksek': 'High', 'Ultra': 'Ultra', 'Zorluk': 'Difficulty', 'Hikâye': 'Story', 'Bekçi': 'Keeper', 'Karayel': 'Karayel', 'Ses': 'Volume', 'Dil': 'Language',
  'Fare hassasiyeti': 'Mouse sensitivity', 'Görüş açısı': 'Field of view', 'Parlaklık': 'Brightness', 'Dikey bakışı ters çevir': 'Invert vertical look', 'Sesleri yazıyla göster': 'Show sound captions', 'Kamera sarsıntısını azalt': 'Reduce camera shake',
  'Kalite değişikliği sayfa yenilenince uygulanır.': 'Quality changes apply after you reload the page.', 'Zorluk hemen geçerli.': 'Difficulty applies right away.', 'Dil değişikliği sayfa yenilenince uygulanır.': 'The language changes after you reload the page.',
  'Boşluk': 'Space', 'Sağ tık': 'Right click', 'Yürü': 'Walk', 'Koş': 'Run', 'Eğil': 'Crouch', 'Zıpla': 'Jump', 'El feneri': 'Torch', 'Işığı odakla ve yak': 'Focus the beam and burn', 'Pil değiştir': 'Change battery', 'İşaret fişeği at': 'Throw a flare',
  'Tuz çemberi dök': 'Pour a salt circle', 'Yarayı sar': 'Bandage wounds', 'Al, oku, kullan': 'Take, read, use', 'Ada haritası': 'Island map', 'Bulunan yazılar': 'Writings found', 'Duraklatıldı': 'Paused', 'Geceyi baştan al': 'Restart the night', 'Kaldığın yerden al': 'Resume from checkpoint', 'Ana menüye dön': 'Main menu',
  'Can': 'Health', 'Akıl': 'Mind', 'Nefes': 'Breath', 'Odak': 'Focus', 'Fener': 'Torch', 'Pil': 'Battery', 'Fişek': 'Flare', 'Sargı': 'Bandage', 'Harita': 'Map', 'Dur': 'Pause', 'Tuz': 'Salt', 'İşaret fişeği': 'Flare', 'Gazyağı': 'Kerosene', 'Hurda': 'Scrap', 'Başarım': 'Achievement',
  'Yakılan': 'Burned', 'Alınan darbe': 'Hits taken', 'Işıksız geçen süre': 'Time without light', 'Bulunan hurda': 'Scrap found', 'tamam': 'done', 'Henüz bir şey bulmadın. Masalara ve sandıklara bak.': 'Nothing yet. Look on tables and crates.',
  // Yükleme
  'Deniz hazırlanıyor': 'Filling the sea', 'Taşlar ıslanıyor': 'Wetting the stones', 'Fenerin camı siliniyor': 'Wiping the lantern glass', 'Ada yükseliyor': 'Raising the island', 'Fener örülüyor': 'Building the lighthouse', 'Orman kuruyor': 'Withering the forest', 'Yollar çiziliyor': 'Drawing the paths', 'Sarnıç doluyor': 'Flooding the cistern', 'Boğulanlar uyanıyor': 'Waking the drowned', 'Işık yandı': 'The light is on',
  'Oyun başlatılamadı: tarayıcın WebGL 2 desteklemiyor olabilir.': 'The game could not start: your browser may not support WebGL 2.',
  // Atölye
  'Pil sargısı': 'Battery winding', 'El feneri pili daha yavaş biter': 'Torch battery drains slower', 'Odak merceği': 'Focus lens', 'Odaklı ışık daha çok yakar': 'The focused beam burns harder', 'Fitil ayarı': 'Trimmed wick', 'Fener lambası daha az gaz yakar': 'The great lamp uses less kerosene', 'Çivili çizme': 'Hobnail boots', 'Koşarken daha geç yorulursun': 'You tire later when running', 'Muşamba palto': 'Oilskin coat', 'Aldığın darbeler hafifler': 'Blows hurt less', 'Bidon askısı': 'Can straps', 'Bir bidon daha taşırsın': 'Carry one more can',
  // Başarımlar
  'İlk nöbet': 'First watch', 'Birinci geceyi atlat': 'Survive the first night', 'Işık yakar': 'Light burns', 'Bir gecede 10 canavar yak': 'Burn 10 of them in one night', 'Kuru kaldın': 'You stayed dry', 'Bir geceyi hiç yara almadan bitir': 'Finish a night without a scratch', 'Işık sönmedi': 'It never went out', 'Beşinci gecede ya da sonrasında lambayı hiç söndürmeden şafağı gör': 'From the fifth night on, reach dawn without the lamp ever going out',
  'Nefes bile alma': 'Not even a breath', 'Sarnıçtan Yankı sana dokunmadan çık': 'Leave the cistern untouched by the Echo', '14 Şubat 1951': '14 February 1951', "Meltem'in son gecesini gör": 'See the last night of the Meltem', 'Yüzük yerini buldu': 'The ring came home', "Nermin'i dinlendir": 'Lay Nermin to rest', 'Arkadaki sandal': 'The boat behind', 'İsimsiz taşı bul': 'Find the nameless stone', 'Arşivci': 'Archivist', 'Bütün yazıları bul': 'Find every writing', 'Usta eli': 'Steady hands', 'Bir geliştirmeyi son seviyeye çıkar': 'Max out an upgrade', 'Lambayı yanık tut': 'Keep the lamp lit', 'Huzur': 'Rest', 'Çanı çal': 'Ring the bell', 'Sabahı olmayan': 'No morning', "Sonsuz Gece'de beş dakika dayan": 'Last five minutes in the Endless Night', 'Oyunu Karayel zorluğunda bitir': 'Finish the game on Karayel difficulty',
  // Etkileşim
  'Gazyağını al': 'Take the kerosene', 'Pilleri al': 'Take the batteries', 'İşaret fişeğini al': 'Take the flare', 'Sargıyı al': 'Take the bandage', 'Tuzu al': 'Take the salt', 'Hurdayı al': 'Take the scrap', 'Mercek kırık': 'The lens is broken', 'Gazyağı dök': 'Pour kerosene', 'Gazyağı dök ve yak': 'Pour kerosene and light it', 'Lambayı yak': 'Light the lamp', 'Lambayı söndür': 'Put out the lamp', 'Gazyağı gerekiyor': 'Needs kerosene', 'Gözlerini dinlendir': 'Rest your eyes', 'Taşın önünde diz çök': 'Kneel at the stone', 'Oku': 'Read',
  'Mektubu oku': 'Read the letter', 'Sigortayı al': 'Take the fuse', 'Sigortayı tak': 'Fit the fuse', 'Kâğıdı oku': 'Read the paper', 'Yüzüğü al': 'Take the ring', 'Yüzüğü mezara bırak': 'Leave the ring on the grave', 'Telsizi dinle': 'Listen to the radio', 'Seyir defterini al': 'Take the logbook', 'Adları oku': 'Read the names', 'Künyeyi al': 'Take the tag', 'Künyeleri anıta bırak': 'Leave the tags at the memorial', 'Notu oku': 'Read the note', 'Mercek parçasını al': 'Take the lens shard', 'Merceği onar': 'Repair the lens', 'Son mektubu oku': 'Read the last letter', 'Kuyudan aşağı in': 'Climb down the well', 'Vanayı çevir': 'Turn the valve', 'Merdiveni tırman': 'Climb the ladder',
  'Telsize konuş': 'Speak into the radio', 'Elini uzat': 'Hold out your hand', 'Çocuğu filikaya bindir': 'Put the child in the lifeboat', 'Filikayı indir': 'Lower the lifeboat', 'Işığı ara': 'Search for the light',
  // Bildirim ve ipuçları
  'Daha fazla bidon taşıyamazsın': "You can't carry more cans", 'Bidonun yok': 'You have no can', 'Pil bitti': 'Battery dead', 'Yedek pil yok': 'No spare battery', 'Pil dolu': 'Battery is full', 'İşaret fişeği yok': 'No flares', 'Sargı yok': 'No bandages', 'Yaran yok': "You're not hurt", 'Tuz yok': 'No salt', 'Burası haritada yok': 'This place is on no map',
  'Shift ile koş, M ile haritaya bak': 'Shift to run, M for the map', 'Bidonu kulenin tepesindeki lambaya götür': 'Carry the can to the lamp at the top of the tower', 'Sağ tıkla ışığı odakla ve yak': 'Hold right click to focus the beam and burn', 'R ile pili değiştir': 'R to change the battery', 'H ile yaranı sar': 'H to bandage yourself', 'G ile işaret fişeği at, uzaklaşırlar': 'G to throw a flare, it drives them back',
  'Lamba söndü. Yukarı çık, yeniden yak': 'The lamp is out. Climb up and relight it', 'Lamba söndü. Gazyağı bul, yak': 'The lamp is out. Find kerosene and light it', 'Gaz bitiyor': 'Running low', 'Şapele yürü, çanı çal': 'Walk to the chapel, ring the bell', 'Sana dokunmayacaklar': 'They will not touch you', 'Çalmaya devam et': 'Keep ringing',
  // Anlatıcı
  'Bir an. Yalnızca bir an kapattım.': 'A moment. I only closed them for a moment.', 'Rüzgâr bir an durdu. Çanı düşündüm.': 'The wind stopped for a moment. I thought of the bell.', 'Karanlık oldu. Hepsi aynı anda durdu.': 'It went dark. They all stopped at once.', 'Sesi duyan yalnızca ben değilim.': "I'm not the only one who heard that.", 'Işık gitti.': 'The light is gone.', 'Kırmızı fener karaya çıktı.': 'The red lantern has come ashore.', 'Şafak.': 'Dawn.',
  'Kuleye yıldırım düştü. Lamba söndü ama gazı duruyor.': 'Lightning struck the tower. The lamp is out, but it still has fuel.', 'Deniz bir an geri çekildi. Hepsi birden geliyor.': 'The sea drew back for a moment. They are all coming at once.', 'Hava döndü. Rüzgâr başka yerden esiyor.': 'The weather turned. The wind blows from somewhere else.', 'Gökyüzü değişti. Gece aynı gece.': 'The sky changed. The night is the same.',
  // Geceler
  'Nöbet': 'The Watch', 'Yağmur': 'Rain', 'Gelin': 'The Bride', 'Telsiz': 'The Radio', 'Kaptan': 'The Captain', 'Zifir': 'Pitch', 'Sonsuz Gece': 'Endless Night',
  'Rüzgâr: poyraz, hafif': 'Wind: north-east, light', 'Rüzgâr: yıldız, orta': 'Wind: north, moderate', 'Rüzgâr: yok. Sis.': 'Wind: none. Fog.', 'Rüzgâr: karayel, fırtına': 'Wind: north-west, storm', 'Rüzgâr: karayel, kar': 'Wind: north-west, snow', 'Rüzgâr: ölçülemedi': 'Wind: could not be measured', '14 Şubat': '14 February', 'Şafak yok': 'No dawn', 'Bu gecenin sabahı yok.': 'This night has no morning.', 'Dayanabildiğin kadar dayan': 'Last as long as you can',
  'Kuzgun Adası, 1985.': 'Raven Island, the Black Sea, 1985.', 'Gazetede tek satırlık bir ilan: “Fener bekçisi aranıyor. Yalnızlığa dayanıklı.”': 'One line in the newspaper: “Lighthouse keeper wanted. Must tolerate solitude.”', 'Adres kısmında benim adım yazıyordu.': 'Where the address should be, it had my name.',
  'Patikayı izle, bekçi evindeki mektubu oku': "Follow the path, read the letter in the keeper's house", 'Ev tepede. Pencerede ışık var; demek biri beni bekliyor.': 'The house is on the hill. A light in the window; so someone is expecting me.', 'Jeneratör kulübesinden gazyağı al': 'Get kerosene from the generator shed', 'Gazyağı kulübede. Kulenin doğusunda olmalı.': 'The kerosene is in the shed. East of the tower, it should be.', 'Kulenin tepesine çık, lambayı yak': 'Climb the tower and light the lamp', 'Merdiven dönerek çıkıyor. Yüz küsur basamak.': 'The stairs wind upward. A hundred-odd steps.', 'Şafağa kadar lambayı yanık tut': 'Keep the lamp lit until dawn', 'Işık döndü. Denizde bir şey de döndü.': 'The light turned. Something in the sea turned too.',
  'İkinci gece.': 'The second night.', 'Gündüz kumsalda ayak izleri saydım. Hepsi denizden geliyordu.': 'By day I counted footprints on the beach. All of them came from the sea.', 'Hiçbiri dönmüyordu.': 'None went back.', 'Fenerin motoru durmuş: kayıkhanede yedek sigorta ara': 'The lamp motor has stopped: look for a spare fuse in the boathouse', 'Işık yanıyor ama dönmüyor. Motorun sigortası gitmiş.': "The light burns but doesn't turn. The motor fuse is gone.", 'Sigortayı kulübedeki panoya tak': 'Fit the fuse in the shed panel', 'Şafağa kadar dayan': 'Survive until dawn', 'Dönüyor. Dön, dön, dön.': 'It turns. Turn, turn, turn.',
  'Üçüncü gece.': 'The third night.', 'Sis öyle kalın ki ışık beyaz bir duvara çarpıp dönüyor.': 'The fog is so thick the light hits a white wall and comes back.', 'Şapelden bir kadın sesi geliyor. Şarkı söylüyor.': "A woman's voice from the chapel. She is singing.", 'Şapele git, sesin kaynağını bul': 'Go to the chapel, find the source of the voice', 'Ses şapelden. Gitmesem de duyacağım.': "The voice is in the chapel. I'll hear it whether I go or not.", "Nermin'in yüzüğünü kuyunun çevresinde ara": "Search around the well for Nermin's ring", 'Yüzüne baktığım sürece kımıldamıyor.': 'As long as I look at her face, she does not move.', "Yüzüğü Nermin'in mezarına bırak": "Leave the ring on Nermin's grave", 'Şarkı sustu. Sessizlik daha beter.': 'The song stopped. The silence is worse.',
  'Dördüncü gece.': 'The fourth night.', 'Rüzgâr karayele döndü.': 'The wind has turned north-west: karayel.', 'Fişi çekili telsiz konuşmaya başladı.': 'The unplugged radio began to speak.', 'Evdeki telsizi dinle': 'Listen to the radio in the house', 'Fişi çekili. Yine de cızırdıyor.': "It's unplugged. It crackles anyway.", 'Doğu kumsalındaki enkazda seyir defterini bul': 'Find the logbook in the wreck on the east beach', 'Meltem. Enkaz doğu kumsalında yatıyor.': 'The Meltem. Her wreck lies on the east beach.',
  'Telsizden feneri çağır': 'Call the lighthouse on the radio', '14 Şubat 1951, 02.17. Ben Kaptan Rıza. Fener hâlâ karanlık.': '14 February 1951, 02:17. I am Captain Rıza. The lighthouse is still dark.', 'Baş tarafta ağlayan çocuğu bul': 'Find the child crying at the bow', 'Çarptık. Su alıyoruz. Baş tarafta biri ağlıyor.': "We've struck. We're taking water. Someone is crying at the bow.", 'Çocuğu iskele tarafındaki filikaya götür': 'Take the child to the lifeboat on the port side', '“Annem nerede?” dedi. Filikanın yanında, dedim.': '“Where is my mother?” By the lifeboat, I said.', 'Vinci çevir, filikayı indir': 'Turn the winch, lower the lifeboat', 'Annesi binmedi. “Yer yok,” dedi. Yer vardı.': 'The mother would not board. “There is no room,” she said. There was room.', 'Sancak küpeştesinden feneri ara': 'Look for the lighthouse from the starboard rail', 'Kırk kişiye ışığa yüzün dedim. Hangi ışığa?': 'I told forty people to swim to the light. What light?', 'Mezarlıktaki anıtta ölenlerin adlarını oku': 'Read the names of the dead on the graveyard memorial', 'Defter elimde ıslanmış. Kırk iki kişi binmiş. Anıtta kırk bir ad var.': 'The logbook is wet in my hand. Forty-two boarded. The memorial has forty-one names.', 'Biri kurtulmuş. Çocuk olan.': 'One survived. The child.',
  'Beşinci gece.': 'The fifth night.', 'Kar yağıyor. Karada tek sıra iz var; adımları iki metre.': 'It is snowing. One line of tracks on land; each step two metres long.', 'Denizin ortasında kırmızı bir fener yürüyor.': 'Out at sea, a red lantern is walking.', 'Yatağın ucundaki kâğıdı oku': 'Read the paper at the foot of the bed', 'Üç künyeyi topla: iskele, mezarlık, dikilitaşlar': 'Collect three tags: dock, graveyard, standing stones', 'El feneri işlemiyormuş. Büyük ışığın yolunda kal.': "The torch won't work on him. Stay in the path of the great light.", 'Künyeleri mezarlıktaki anıta bırak': 'Leave the tags at the graveyard memorial', 'Saydı. Başını eğdi. Denize döndü.': 'He counted. He bowed his head. He turned back to the sea.',
  'Altıncı gece.': 'The sixth night.', 'Ay doğmadı.': 'The moon did not rise.', 'Işık yanmıyor. Biri merceği kırmış.': 'The light will not burn. Someone has broken the lens.', 'Masadaki notu oku': 'Read the note on the table', 'İki mercek parçasını bul: şapel, kayıkhane': 'Find two lens shards: chapel, boathouse', 'Üç yer. Işıksız.': 'Three places. No light.', 'Son parça sarnıçta: kuyudan aşağı in': 'The last shard is in the cistern: climb down the well', 'Kuyunun dibinden soğuk bir nefes geliyor.': 'A cold breath rises from the bottom of the well.', 'Üç vanayı çevirip suyu boşalt': 'Turn three valves to drain the water', 'Su dizime kadar. Bir şey dinliyor.': 'Water to my knees. Something is listening.', 'Ters duran başın dibindeki parçayı al': 'Take the shard beneath the upturned head', 'Su çekildi. Ortada bir yüz var, baş aşağı.': 'The water has drained. There is a face in the middle, upside down.', 'Köşedeki merdivenden çık': 'Leave by the ladder in the corner', 'Merdiven karşı köşede. Yavaş.': 'The ladder is in the far corner. Slowly.', 'Kulenin tepesinde merceği onar': 'Repair the lens at the top of the tower', 'Yandı. Şimdi hepsi nereye gideceğini biliyor.': 'It burns. Now they all know where to go.',
  'Yedinci gece.': 'The seventh night.', 'Bugün 14 Şubat.': 'Today is 14 February.', 'Hepsi kıyıda durmuş, kuleye bakıyor.': 'They all stand on the shore, watching the tower.', 'Lamba odasında bir mektup var': 'There is a letter in the lamp room', 'Işığın altında bir zarf. Üstünde adım yazıyor.': 'An envelope beneath the light. It has my name on it.', 'Lambayı şafağa kadar yanık tut — ya da söndürüp şapelin çanını çal': 'Keep the lamp lit until dawn — or put it out and ring the chapel bell', 'Ya bekçi olurum, ya da biri artık onları karaya çağırır.': 'Either I become the keeper, or someone finally calls them ashore.',
  // Sonlar
  'Şafak söktü. Deniz geri çekildi.': 'Dawn broke. The sea drew back.', 'Lamba yanıyor. Yarın gece de yanacak.': 'The lamp is burning. It will burn tomorrow night too.', 'Otuz dört sene sonra gazeteye bir ilan vereceğim.': 'Thirty-four years from now I will place a notice in the newspaper.', '“Fener bekçisi aranıyor. Yalnızlığa dayanıklı.”': '“Lighthouse keeper wanted. Must tolerate solitude.”', 'Başka bir yol daha vardı.': 'There was another way.',
  'Çan kırk bir kere çaldı.': 'The bell rang forty-one times.', 'Her çalışta biri durdu, yüzünü toprağa döndü ve kalmadı.': 'With each toll one of them stopped, turned to the earth, and was gone.', 'En son bir kadın kaldı. Yanağıma dokundu. Eli sıcaktı.': 'One woman was left. She touched my cheek. Her hand was warm.', '“Arkadaki sandaldaydım,” dedi. “Geldim işte.”': '“I was in the boat behind,” she said. “Here I am.”', "Kuzgun Feneri 1985'te kapatıldı. Adada kimse yaşamıyor.": 'Raven Light was closed in 1985. No one lives on the island.',
  // Ölümler ve fısıltılar
  'Seni denize götürdüler.': 'They took you to the sea.', 'Ciğerlerin suyla doldu.': 'Your lungs filled with water.', 'Karanlıkta koşan sendin. Onlar daha hızlıydı.': 'You ran in the dark. They were faster.', 'Gözünü kırptın.': 'You blinked.', 'Seni duydu.': 'It heard you.', 'Kaptan tayfasına bir kişi daha yazdı.': 'The Captain added one more to his crew.', 'Denizin sesini kendi sesin sandın.': "You mistook the sea's voice for your own.", 'Su adını biliyordu.': 'The water knew your name.',
  '“ışığa yüz”': '“swim to the light”', '“burası soğuk”': '“it is cold here”', '“altı yaşındaydın”': '“you were six years old”', '“arkana bakma”': "“don't look back”", '“neden söndürdün”': '“why did you put it out”', '“annen burada”': '“your mother is here”', '“dön”': '“come back”', '“bizi say”': '“count us”',
  // Harita
  'KUZGUN ADASI': 'RAVEN ISLAND', 'Fener Kulesi': 'Lighthouse', 'Bekçi Evi': "Keeper's House", 'Jeneratör Kulübesi': 'Generator Shed', 'Şapel': 'Chapel', 'Mezarlık': 'Graveyard', 'Kayıkhane': 'Boathouse', 'İskele': 'Dock', 'Meltem Enkazı': 'Wreck of the Meltem', 'Kuyu': 'Well', 'Dikilitaşlar': 'Standing stones',
  // Yazılar
  'Masadaki mektup': 'The letter on the table', 'İskeleye çakılı tahta': 'Board nailed to the dock', 'Çakıyla kazınmış': 'Carved with a knife', 'Ölçüm defteri': 'The measurements book', 'Sunaktaki dua kâğıdı': 'Prayer slip on the altar', 'Şapelin rahibi': 'The chapel priest', 'Telsiz kaydı': 'Radio record', '14 Şubat 1951, 02.17': '14 February 1951, 02:17', 'Meltem seyir defteri': 'Logbook of the Meltem', 'Kaptan Rıza': 'Captain Rıza', 'Islak kâğıt': 'Wet paper', 'Yazı titrek': 'In a trembling hand', 'Aceleyle yazılmış': 'Written in haste', 'Tuz çuvalının etiketi': 'Label on the salt sack', 'Sandıktaki muşamba defter': 'Oilcloth notebook on the crate', "İdris'in son mektubu": "İdris's last letter", 'Lamba odası': 'The lamp room', 'İsimsiz taş': 'The nameless stone', 'Taşın arkası, çok küçük harflerle': 'Back of the stone, in very small letters', 'Bebek patiğinin içindeki not': "Note inside a baby's bootee", 'Kurşun kalem': 'In pencil', 'Dikilitaştaki kazıma': 'Carving on the standing stone', 'Eski yazı': 'Old script', 'Sarnıç duvarındaki çentikler': 'Scratches on the cistern wall', 'Tırnakla': 'With fingernails', 'Sandıktaki liste': 'The list in the chest', 'Meltem yolcu listesi': 'Passenger list of the Meltem',
};

export const EN_NOTES = {
  idris: `Child,

If you are here, you came off the boat, and if you came off the boat there is no going back; this island sees one boat in seven days.

There is one rule: THE LIGHT MUST NOT GO OUT. The kerosene is in the shed; pour it into the tank at the top of the tower. Pass the night counting the light as it turns on the ceiling. They will not step where the light falls.

Do not ask what they are. You will see on the first night.

Shine the torch in their eyes. Spare the battery.

— İdris, keeper, thirty-four years`,
  dockNote: `TO ARRIVING BOATS:

Do not moor at night.
If you see a hand in the water, do not take it.
If they say your name, do not answer.`,
  tide: `3 October. North-easter. I counted four.
9 October. Rain. Eleven.
17 October. Wind turning north-west. I counted to twenty, then stopped counting.

The closer the wind turns to karayel, the more there are. They all come from one place: the cove where the wreck lies.

Tonight some of them walked on all fours. They run. They do not like the light, but they no longer fear it.`,
  nerminLetter: `The bride's name was Nermin. She boarded the Meltem in her wedding dress; the wedding was to be in Trabzon.

When we took her from the sea her finger was bare. The ring was found by the well; no one would say how.

She has walked ever since. SHE DOES NOT MOVE WHILE YOU LOOK AT HER FACE. Do not blink. Do not turn your back.

If someone took the ring to her grave, perhaps she would stop.`,
  radio: `— Raven Light, this is the Meltem. We cannot see your light.

— Raven Light, answer. The karayel is driving us onto the rocks. You have NO light.

— There are forty-two of us. There is a child. For God's sake, someone light the lamp.

— ...

— We are taking water. Look for the light. Swim to the light. SWIM TO THE LIGHT.`,
  shipLog: `02.05 — No sight of the lighthouse. By the chart it should be dead ahead.
02.11 — I know the keeper. İdris does not sleep.
02.20 — We struck.
02.31 — There is one lifeboat. I put the six-year-old in it. The mother did not get in; she said there was no room. There was room.
02.40 — I told the others to swim to the light. There is no light, but what else could I say.

I am staying with the ship. If they ever light that lamp, I will find it.`,
  captainNote: `The Captain came ashore tonight. He carries a lantern; it burns red.

The torch does nothing to him. Only the GREAT LIGHT stops him, and only for a while.

He is looking for his crew's tags. Three were left on the island: the dock, the graveyard, the standing stones. Leave them at the memorial and perhaps he will count his crew and go.`,
  lensNote: `It was I who broke the lens.

I split it in three and hid it: the chapel, the boathouse, and the deepest place, the cistern under the well. I thought that without the light they would not come. I was wrong: they come in the dark too, they only do not know where to go. They wander all over the island.

I have been thinking for thirty-four years. They are not running from the light. That was only what I believed.`,
  salt: `The sea knows its own salt.

We used to pour it on the doorstep, as my grandmother did. Stand in the middle of the circle and they cannot enter. It does not work on the Captain; he has carried salt, and the dead, too.

In rain and damp it melts fast.`,
  cistern: `They say the Genoese built it. The head beneath the columns stands upside down, so that it will not look.

There is someone down here. Not from the Meltem; older. It has no eyes and does not care about light. IT HEARS. Walk crouched, do not run, do not splash.

If you must make a sound, throw the sound elsewhere. A flare hisses, and it goes to that.

I left the shard at the foot of the head. You will not find it while the water is up. Three valves drain it, but all three scream when they turn.`,
  echoWall: `WE WERE KEEPERS TOO

we lit fires where the tower stands
one night we slept

now we only listen`,
  confession: `I was the one who called you. I placed the notice, I found your name.

That night I put out the lamp. I was not asleep, nor drunk. The kerosene had run out and I could not be bothered to go down for more. "What harm in an hour," I said. It came to forty-one people.

The child in the lifeboat was you.

They were swimming to the light, child. For thirty-four years they have been swimming still. While the light burns they see a shore they can never reach. It is I who keep them here.

If you put out the lamp and ring the chapel bell, they will find the sound, and perhaps the earth as well. Or you can keep it burning; the island will not be without a keeper. I had the courage for neither.

Your mother lies in the fourth row, under the stone with no name.`,
  mother: `I do not know if my child is grown.
I did not look back while they rowed; if I had, I would not have been let go.

If you are cold, my scarf is in the lifeboat.
If you see the light, tell me too.`,
  lullaby: 'If it wakes, tell it: mother is in the boat just behind.',
  carving: `The sea gives back what it took.
It takes back what it gave.
The one who stands between is the keeper.`,
  crew: `Forty-two names. Forty-one crossed out in red pencil.

Beside the one that is not, an age is written: 6.
And a note by hand: "Will come when grown."`,
};

const CAPTION_WORDS = {
  inleme: 'moaning', 'boğuk hırıltı': 'wet gurgling', tıkırtı: 'clicking', çığlık: 'scream', 'kadın şarkı söylüyor': 'a woman singing', 'uzakta sis düdüğü': 'distant foghorn', 'gök gürlüyor': 'thunder', çan: 'bell', fısıltı: 'whispering', gıcırtı: 'creaking', 'gemi inliyor': 'the ship groans', 'dalga güverteye vuruyor': 'a wave hits the deck', çözülme: 'something dissolves', 'kargalar havalanıyor': 'crows take off', 'lamba söndü': 'the lamp goes out', 'yıldırım düştü': 'lightning strikes', 'vana çığlık atıyor': 'the valve screams', 'su çekiliyor': 'water draining', 'iç çekiş': 'a sigh',
  önde: 'ahead', arkada: 'behind', sağda: 'right', solda: 'left',
};

/** Sayı ya da saat taşıyan metinler. */
const PATTERNS = [
  [/^\[(.+?)(?:, (önde|arkada|sağda|solda))?\]$/, (_, what, side) => `[${CAPTION_WORDS[what] ?? what}${side ? `, ${CAPTION_WORDS[side]}` : ''}]`],
  [/^([IVX∞]+)\. gece, saat (.+)$/, (_, n, c) => `Night ${n}, ${c}`],
  [/^([IVX∞]+)\. gece bitti$/, (_, n) => `Night ${n} is over`],
  [/^([IVX∞]+)\. geceyi bekle$/, (_, n) => `Wait for night ${n}`],
  [/^([IVX∞]+)\. gece, (.+)$/, (_, n, name) => `Night ${n}, ${EN[name] ?? name}`],
  [/^(\d+) hurda$/, (_, n) => `${n} scrap`],
  [/^En uzun: (.+)$/, (_, t) => `Longest: ${t}`],
  [/^(.+) dayandın\. En uzun: (.+)$/, (_, t, best) => `You lasted ${t}. Longest: ${best}`],
];

export const LANGUAGES = ['tr', 'en'];
let current = 'tr';

export function translate(text) {
  if (current === 'tr') return text;
  const key = text.trim();
  if (EN[key]) return text.replace(key, EN[key]);
  const hit = PATTERNS.find(([re]) => re.test(key));
  return hit ? key.replace(...hit) : text;
}

function translateTree(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = root.nodeType === Node.TEXT_NODE ? [root] : [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) { const out = translate(n.data); if (out !== n.data) n.data = out; }
}

/** Ekrana sonradan yazılan her metni boyanmadan önce çevirir. */
export function initLanguage(lang) {
  current = lang;
  document.documentElement.lang = lang;
  if (lang === 'tr') return;
  document.title = 'KARAYEL — Keep the light burning';
  translateTree(document.body);
  new MutationObserver((list) => { for (const m of list) { if (m.type === 'characterData') translateTree(m.target); else m.addedNodes.forEach(translateTree); } }).observe(document.body, { subtree: true, childList: true, characterData: true });
}

export const language = () => current;
