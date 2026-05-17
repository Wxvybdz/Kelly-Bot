require('dotenv').config();

const { Client, GatewayIntentBits, ChannelType } = require('discord.js');
const {
  joinVoiceChannel,
  getVoiceConnection,
  entersState,
  VoiceConnectionStatus
} = require('@discordjs/voice');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates
  ]
});

const guildId = process.env.GUILD_ID;
const voiceChannelId = process.env.VOICE_CHANNEL_ID;

async function joinTargetVoiceChannel() {
  try {
    const guild = await client.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(voiceChannelId);

    if (!channel || channel.type !== ChannelType.GuildVoice) {
      console.log('❌ Voice channel not found or is not a voice channel.');
      return;
    }

    const existingConnection = getVoiceConnection(guildId);

    if (
      existingConnection &&
      existingConnection.joinConfig.channelId === voiceChannelId &&
      existingConnection.state.status !== VoiceConnectionStatus.Destroyed
    ) {
      return;
    }

    const connection = joinVoiceChannel({
      channelId: voiceChannelId,
      guildId,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: true,
      selfMute: false
    });

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      console.log('⚠️ Disconnected from VC. Trying to rejoin...');

      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000)
        ]);
      } catch {
        try {
          connection.destroy();
        } catch {}

        setTimeout(joinTargetVoiceChannel, 2_000);
      }
    });

    connection.on(VoiceConnectionStatus.Destroyed, () => {
      console.log('⚠️ Voice connection destroyed. Rejoining...');
      setTimeout(joinTargetVoiceChannel, 2_000);
    });

    console.log(`✅ Joined VC: ${channel.name}`);
  } catch (error) {
    console.error('❌ Failed to join VC:', error);
    setTimeout(joinTargetVoiceChannel, 5_000);
  }
}

client.once('ready', async () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  await joinTargetVoiceChannel();

  setInterval(() => {
    joinTargetVoiceChannel();
  }, 30_000);
});

client.on('voiceStateUpdate', async (oldState, newState) => {
  if (oldState.member?.id !== client.user.id && newState.member?.id !== client.user.id) {
    return;
  }

  const botChannelId = newState.channelId;

  if (botChannelId !== voiceChannelId) {
    console.log('⚠️ Bot was moved/disconnected. Rejoining target VC...');
    setTimeout(joinTargetVoiceChannel, 1_500);
  }
});

client.login(process.env.TOKEN);