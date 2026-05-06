import config from '../config/config.json';

const multerConfig = {
  dest: `${config.uploadFolderPath}/`,
};

export default multerConfig;
