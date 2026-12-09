export type Lang = "en" | "zh" | "es";
export const languages: {
  id: Lang;
  name: string;
  native: string;
  voice: string;
}[] = [
  { id: "en", name: "English", native: "English", voice: "en-US" },
  { id: "zh", name: "Chinese", native: "简体中文", voice: "zh-CN" },
  { id: "es", name: "Spanish", native: "Español", voice: "es-ES" },
];
export type Scene =
  | "essentials"
  | "flight"
  | "cruise"
  | "food"
  | "stay"
  | "explore"
  | "help";
export const scenes: { id: Scene; name: string; description: string }[] = [
  { id: "essentials", name: "Everyday", description: "A good place to start" },
  {
    id: "flight",
    name: "At the airport",
    description: "From check-in to touchdown",
  },
  { id: "cruise", name: "On a cruise", description: "On board and ashore" },
  { id: "food", name: "Food & drink", description: "Order with confidence" },
  { id: "stay", name: "Your stay", description: "Make yourself at home" },
  {
    id: "explore",
    name: "Out & about",
    description: "Find your way, your way",
  },
  {
    id: "help",
    name: "Need help",
    description: "Clear words when they matter",
  },
];
export interface Phrase {
  id: string;
  scene: Scene;
  en: string;
  zh: string;
  es: string;
}
// Authored travel phrases. Stable IDs are used for bookmarks and backups.
const rows: Record<Scene, string> = {
  essentials: `Hello!|你好！|¡Hola!
Thank you for your help.|谢谢你的帮助。|Gracias por su ayuda.
Please speak more slowly.|请说慢一点。|Por favor, hable más despacio.
Could you say that again?|可以再说一遍吗？|¿Puede repetirlo?
I don't understand.|我不明白。|No entiendo.
Do you speak English?|你会说英语吗？|¿Habla inglés?
Do you speak Chinese?|你会说中文吗？|¿Habla chino?
Please type your reply here.|请在这里输入你的回复。|Por favor, escriba su respuesta aquí.
Please write it down.|请把它写下来。|Por favor, escríbalo.
Yes, please.|好的，谢谢。|Sí, por favor.
No, thank you.|不用了，谢谢。|No, gracias.
Excuse me.|打扰一下。|Disculpe.
I'm sorry.|对不起。|Lo siento.
Where is the restroom?|洗手间在哪里？|¿Dónde está el baño?
How much does it cost?|这个多少钱？|¿Cuánto cuesta?
Can you show me on the map?|可以在地图上指给我看吗？|¿Me lo puede mostrar en el mapa?
One moment, please.|请稍等。|Un momento, por favor.
Have a lovely day!|祝你今天愉快！|¡Que tenga un buen día!`,
  flight: `Where is the check-in desk?|值机柜台在哪里？|¿Dónde está el mostrador de facturación?
Where is my boarding gate?|我的登机口在哪里？|¿Dónde está mi puerta de embarque?
What time does boarding start?|几点开始登机？|¿A qué hora empieza el embarque?
Is this the line for boarding?|这是登机的队伍吗？|¿Esta es la fila para embarcar?
I have a connecting flight.|我需要转机。|Tengo un vuelo de conexión.
My flight has been delayed.|我的航班延误了。|Mi vuelo se ha retrasado.
Could I have an aisle seat?|可以给我一个靠过道的座位吗？|¿Me puede dar un asiento de pasillo?
Could I have a window seat?|可以给我一个靠窗的座位吗？|¿Me puede dar un asiento de ventanilla?
I think this is my seat.|我想这是我的座位。|Creo que este es mi asiento.
Could I have a glass of water, please?|请给我一杯水，谢谢。|¿Me puede dar un vaso de agua, por favor?
Could I have a blanket, please?|可以给我一条毯子吗？|¿Me puede dar una manta, por favor?
Could you help me with my bag?|可以帮我拿一下行李吗？|¿Me puede ayudar con mi equipaje?
Where is baggage claim?|行李提取处在哪里？|¿Dónde se recoge el equipaje?
My suitcase hasn't arrived.|我的行李箱还没到。|Mi maleta no ha llegado.
I need assistance getting to my gate.|我需要帮助前往登机口。|Necesito ayuda para llegar a mi puerta de embarque.
How long is the flight?|飞行时间有多长？|¿Cuánto dura el vuelo?`,
  cruise: `What time do we need to be back on board?|我们需要几点回到船上？|¿A qué hora tenemos que estar de vuelta a bordo?
Is this the ship's time or local time?|这是船上时间还是当地时间？|¿Es la hora del barco o la hora local?
Could you help me find my cabin?|可以帮我找到我的船舱吗？|¿Me puede ayudar a encontrar mi camarote?
Where is the gangway?|上下船的通道在哪里？|¿Dónde está la pasarela?
Where does the shuttle to the ship leave from?|回船的接驳车在哪里出发？|¿De dónde sale el autobús de regreso al barco?
Where is the meeting point for the excursion?|岸上游的集合地点在哪里？|¿Dónde es el punto de encuentro para la excursión?
Is there an extra charge for this activity?|这项活动需要额外付费吗？|¿Esta actividad tiene un costo adicional?
Is this included in my package?|这个包含在我的套餐里吗？|¿Esto está incluido en mi paquete?
Where is the medical center?|医务室在哪里？|¿Dónde está el centro médico?
The movement of the ship is making me feel sick.|船的晃动让我觉得不舒服。|El movimiento del barco me está causando mareo.
I have lost my cabin key card.|我的船舱房卡丢了。|He perdido la tarjeta de mi camarote.
Which deck is the restaurant on?|餐厅在第几层甲板？|¿En qué cubierta está el restaurante?
Where is my muster station?|我的紧急集合点在哪里？|¿Dónde está mi punto de reunión de emergencia?
What time does the ship leave?|船几点出发？|¿A qué hora sale el barco?
Is a tender boat needed to go ashore?|上岸需要乘接驳船吗？|¿Hay que tomar una lancha para bajar a tierra?
Could you explain this charge on my bill?|可以解释一下账单上的这笔费用吗？|¿Me puede explicar este cargo en mi cuenta?`,
  food: `A table for two, please.|请给我们一张两人桌。|Una mesa para dos, por favor.
May I see the menu, please?|可以给我看看菜单吗？|¿Me puede traer el menú, por favor?
What do you recommend?|你推荐什么？|¿Qué me recomienda?
I would like this one, please.|我要这个，谢谢。|Quisiera esto, por favor.
Do you have vegetarian options?|有素食吗？|¿Tienen opciones vegetarianas?
I don't eat meat or fish.|我不吃肉和鱼。|No como carne ni pescado.
I am allergic to peanuts.|我对花生过敏。|Tengo alergia al cacahuete.
I am allergic to shellfish.|我对贝类和甲壳类海鲜过敏。|Tengo alergia a los mariscos.
I am allergic to milk.|我对牛奶过敏。|Tengo alergia a la leche.
Does this contain nuts?|这个含坚果吗？|¿Esto contiene frutos secos?
Please check the ingredients with the kitchen.|请向厨房确认一下食材。|Por favor, confirme los ingredientes con la cocina.
No alcohol, please.|请不要加酒。|Sin alcohol, por favor.
Not spicy, please.|请不要放辣。|Sin picante, por favor.
Still water, please.|请给我不含气的水。|Agua sin gas, por favor.
Could I have the bill, please?|请结账，谢谢。|La cuenta, por favor.
Can we pay separately?|我们可以分开付款吗？|¿Podemos pagar por separado?
Can I take this to go?|这个可以打包吗？|¿Me lo puede poner para llevar?
Is the tip included?|小费包含在内了吗？|¿Está incluida la propina?`,
  stay: `Hello, I have a reservation.|你好，我有预订。|Hola, tengo una reserva.
Can I check in now?|我现在可以办理入住吗？|¿Puedo hacer el registro de entrada ahora?
What time is check-out?|几点退房？|¿A qué hora es la salida?
Can I leave my luggage here?|可以把行李寄存在这里吗？|¿Puedo dejar mi equipaje aquí?
Is breakfast included?|包含早餐吗？|¿Está incluido el desayuno?
What is the Wi-Fi password?|无线网络密码是什么？|¿Cuál es la contraseña del wifi?
My room key isn't working.|我的房卡不能用了。|La llave de mi habitación no funciona.
The air conditioning isn't working.|空调坏了。|El aire acondicionado no funciona.
There is no hot water.|没有热水。|No hay agua caliente.
Could I have clean towels?|可以给我干净的毛巾吗？|¿Me puede traer toallas limpias?
Could I have a quieter room?|可以换一间安静一点的房间吗？|¿Me puede dar una habitación más tranquila?
Could you call a taxi for me?|可以帮我叫一辆出租车吗？|¿Me puede pedir un taxi?
Could I have a receipt?|可以给我收据吗？|¿Me puede dar un recibo?
Where is the elevator?|电梯在哪里？|¿Dónde está el ascensor?`,
  explore: `How do I get to the city center?|怎么去市中心？|¿Cómo llego al centro de la ciudad?
Where is the nearest bus stop?|最近的公交车站在哪里？|¿Dónde está la parada de autobús más cercana?
Does this bus go to the port?|这辆公交车去港口吗？|¿Este autobús va al puerto?
Where can I buy a ticket?|在哪里买票？|¿Dónde puedo comprar un billete?
Two tickets, please.|请给我两张票。|Dos billetes, por favor.
Please take me to this address.|请带我去这个地址。|Por favor, lléveme a esta dirección.
Please stop here.|请在这里停车。|Pare aquí, por favor.
Can I pay by card?|可以刷卡吗？|¿Puedo pagar con tarjeta?
Where is an ATM?|自动取款机在哪里？|¿Dónde hay un cajero automático?
What time do you close?|你们几点关门？|¿A qué hora cierran?
May I try this on?|我可以试穿吗？|¿Me lo puedo probar?
Do you have a different size?|有其他尺码吗？|¿Tiene otra talla?
I am just looking, thank you.|我只是看看，谢谢。|Solo estoy mirando, gracias.
Is it within walking distance?|可以走路到那里吗？|¿Se puede llegar andando?
Is there a step-free entrance?|有无台阶入口吗？|¿Hay una entrada sin escalones?
Could you take a photo of us?|可以帮我们拍张照吗？|¿Nos puede hacer una foto?`,
  help: `I need help.|我需要帮助。|Necesito ayuda.
Please call an ambulance.|请叫救护车。|Por favor, llame a una ambulancia.
Please call the police.|请报警。|Por favor, llame a la policía.
I need a doctor.|我需要医生。|Necesito un médico.
I am having trouble breathing.|我呼吸困难。|Me cuesta respirar.
I have chest pain.|我胸口疼。|Me duele el pecho.
I have a severe allergy.|我有严重的过敏症。|Tengo una alergia grave.
I have lost my passport.|我的护照丢了。|He perdido mi pasaporte.
I have lost my phone.|我的手机丢了。|He perdido mi teléfono.
I can't find my child.|我找不到我的孩子了。|No encuentro a mi hijo.
I am lost. Could you help me?|我迷路了，可以帮我吗？|Me he perdido. ¿Me puede ayudar?
Where is the nearest pharmacy?|最近的药店在哪里？|¿Dónde está la farmacia más cercana?
Please contact my emergency contact.|请联系我的紧急联系人。|Por favor, avise a mi contacto de emergencia.
I need an interpreter.|我需要翻译人员。|Necesito un intérprete.
I use a wheelchair.|我使用轮椅。|Uso una silla de ruedas.
Please stay with me until help arrives.|请陪我等到救援到来。|Por favor, quédese conmigo hasta que llegue ayuda.`,
};
export const phrases: Phrase[] = Object.entries(rows).flatMap(
  ([scene, table]) =>
    table.split("\n").map((row, i) => {
      const [en, zh, es] = row.split("|");
      return { id: `${scene}-${i + 1}`, scene: scene as Scene, en, zh, es };
    }),
);
export function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\p{P}\p{S}\s]/gu, "");
}
export function findPhrase(text: string, from: Lang) {
  const key = normalize(text);
  return phrases.find((p) => normalize(p[from]) === key);
}
export function searchPhrases(
  query: string,
  scene: Scene | "all",
  saved?: string[],
) {
  const q = query.trim().toLocaleLowerCase();
  return phrases.filter(
    (p) =>
      (scene === "all" || p.scene === scene) &&
      (!saved || saved.includes(p.id)) &&
      (!q || [p.en, p.zh, p.es].some((t) => t.toLocaleLowerCase().includes(q))),
  );
}
